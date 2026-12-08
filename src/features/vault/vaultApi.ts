import {
  createKeyCheck,
  DEFAULT_KDF,
  deriveVaultKey,
  encryptJson,
  type EncryptedPayload,
  type KdfParams,
  randomBase64,
} from "@/lib/crypto";
import { supabase } from "@/lib/supabase";
import type { VaultItemData, VaultMeta } from "@/types/vault";

/** The signed-in user isn't on the database's allow-list. */
export class VaultAccessDeniedError extends Error {
  constructor() {
    super("Access to the vault was denied.");
    this.name = "VaultAccessDeniedError";
  }
}

type VaultRow = { kdf: KdfParams; salt: string; key_check: EncryptedPayload };
type ItemRow = { id: string; encrypted: EncryptedPayload | null };

function check<T>(result: { data: T; error: { code?: string } | null }): T {
  if (result.error) {
    if (result.error.code === "42501") throw new VaultAccessDeniedError();
    throw result.error;
  }
  return result.data;
}

const toRow = (meta: VaultMeta): VaultRow => ({
  kdf: meta.kdf,
  salt: meta.salt,
  key_check: meta.keyCheck,
});

// Writes from this tab refresh the item list immediately, even before (or
// without) a Realtime event arriving.
const localChange = new Set<() => void>();
const notifyLocalChange = () => localChange.forEach((listener) => listener());

export async function loadVaultMeta(uid: string): Promise<VaultMeta | null> {
  // RLS hides rows instead of erroring, so check the allow-list explicitly.
  const allowed = check(await supabase.rpc("is_vault_user"));
  if (!allowed) throw new VaultAccessDeniedError();

  const row = check(
    await supabase
      .from("vaults")
      .select("kdf, salt, key_check")
      .eq("user_id", uid)
      .maybeSingle<VaultRow>(),
  );
  return row ? { kdf: row.kdf, salt: row.salt, keyCheck: row.key_check } : null;
}

/** Derives a fresh key (new random salt) for a passphrase. */
export async function newKey(passphrase: string): Promise<{ meta: VaultMeta; key: CryptoKey }> {
  const salt = randomBase64(16);
  const key = await deriveVaultKey(passphrase, salt, DEFAULT_KDF);
  return { key, meta: { kdf: DEFAULT_KDF, salt, keyCheck: await createKeyCheck(key) } };
}

// `uid` is kept for symmetry; RLS and column defaults bind rows to auth.uid().
export async function createVault(_uid: string, passphrase: string) {
  const result = await newKey(passphrase);
  check(await supabase.from("vaults").insert(toRow(result.meta)));
  return result;
}

export type EncryptedDoc = { id: string; encrypted?: EncryptedPayload };

async function fetchItems(uid: string): Promise<EncryptedDoc[]> {
  const rows = check(
    await supabase.from("vault_items").select("id, encrypted").eq("user_id", uid),
  ) as ItemRow[];
  return rows.map((row) => ({ id: row.id, encrypted: row.encrypted ?? undefined }));
}

/**
 * Live item list: loads everything, then reloads whenever Realtime reports a
 * change (or this tab writes). The vault is small, so a full reload is simpler
 * and more robust than patching rows from change events.
 */
export function subscribeItems(
  uid: string,
  onChange: (docs: EncryptedDoc[]) => void,
  onError: (error: Error) => void,
) {
  let closed = false;
  let running = false;
  let queued = false;

  async function refresh() {
    if (closed) return;
    if (running) {
      queued = true;
      return;
    }
    running = true;
    try {
      const docs = await fetchItems(uid);
      if (!closed) onChange(docs);
    } catch (err) {
      if (!closed) onError(err as Error);
    } finally {
      running = false;
      if (queued) {
        queued = false;
        void refresh();
      }
    }
  }

  localChange.add(refresh);
  const channel = supabase
    .channel(`vault-items-${uid}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "vault_items", filter: `user_id=eq.${uid}` },
      () => void refresh(),
    )
    // Realtime ignores filters on DELETE events (they only carry the row id), so
    // listen for all deletes; RLS already limits this table to one user.
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "vault_items" }, () =>
      void refresh(),
    )
    .subscribe((status) => {
      // (Re)connected: catch up on anything missed while offline.
      if (status === "SUBSCRIBED") void refresh();
    });

  void refresh();

  return () => {
    closed = true;
    localChange.delete(refresh);
    void supabase.removeChannel(channel);
  };
}

export async function writeItem(
  _uid: string,
  key: CryptoKey,
  data: VaultItemData,
  id?: string,
): Promise<string> {
  const encrypted = await encryptJson(key, data);
  if (id) {
    check(await supabase.from("vault_items").update({ encrypted }).eq("id", id));
    notifyLocalChange();
    return id;
  }
  const created = check(
    await supabase
      .from("vault_items")
      .insert({ encrypted, v: 1 })
      .select("id")
      .single<{ id: string }>(),
  );
  if (!created) throw new Error("Insert returned no row.");
  notifyLocalChange();
  return created.id;
}

/** One multi-row insert, so it's atomic. */
export async function addItems(_uid: string, key: CryptoKey, items: VaultItemData[]) {
  const rows = await Promise.all(
    items.map(async (item) => ({ encrypted: await encryptJson(key, item), v: 1 })),
  );
  check(await supabase.from("vault_items").insert(rows));
  notifyLocalChange();
}

export async function removeItem(_uid: string, id: string) {
  check(await supabase.from("vault_items").delete().eq("id", id));
  notifyLocalChange();
}

/**
 * Re-encrypts every item with a new key and swaps the vault's salt/key check,
 * all in one database transaction (the `rekey_vault` function) so the vault is
 * never left half re-keyed.
 */
export async function rekeyVault(
  _uid: string,
  items: Array<{ id: string; data: VaultItemData }>,
  newPassphrase: string,
) {
  const result = await newKey(newPassphrase);
  const encrypted = await Promise.all(
    items.map(async (item) => ({
      id: item.id,
      encrypted: await encryptJson(result.key, item.data),
    })),
  );
  check(await supabase.rpc("rekey_vault", { p_meta: result.meta, p_items: encrypted }));
  return result;
}
