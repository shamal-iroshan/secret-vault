import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";

import { VaultContext, type VaultContextValue } from "@/features/vault/vault-context";
import {
  addItems,
  type EncryptedDoc,
  rekeyVault,
  removeItem,
  subscribeItems,
  writeItem,
} from "@/features/vault/vaultApi";
import { buildBackup, decryptBackup, parseBackup } from "@/lib/backup";
import { decryptJson, unlockKey } from "@/lib/crypto";
import {
  emptyItem,
  itemData,
  normalizeItem,
  PASSWORD_FIELD,
  type VaultItem,
  type VaultItemData,
  type VaultMeta,
} from "@/types/vault";

type Props = {
  user: User;
  meta: VaultMeta;
  vaultKey: CryptoKey;
  onRekeyed: (meta: VaultMeta, key: CryptoKey) => void;
  onLock: () => void;
  children: ReactNode;
};

type CacheEntry = { data: string; item: VaultItem };

async function decryptDoc(key: CryptoKey, entry: EncryptedDoc): Promise<VaultItem> {
  try {
    if (!entry.encrypted) throw new Error("missing payload");
    const data = await decryptJson<Partial<VaultItemData>>(key, entry.encrypted);
    return { ...normalizeItem(data), id: entry.id };
  } catch {
    return { ...emptyItem("note"), id: entry.id, title: "Unreadable item", unreadable: true };
  }
}

function sortItems(items: VaultItem[]): VaultItem[] {
  return [...items].sort((a, b) =>
    a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
  );
}

export function VaultProvider({ user, meta, vaultKey, onRekeyed, onLock, children }: Props) {
  const [items, setItems] = useState<VaultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const cache = useRef(new Map<string, CacheEntry>());
  const itemsRef = useRef(items);
  /** Ignore snapshots while re-keying (they'd briefly look unreadable). */
  const paused = useRef(false);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Live sync: decrypt only documents whose ciphertext changed.
  useEffect(() => {
    let cancelled = false;
    let sequence = 0;
    cache.current = new Map();
    paused.current = false;

    const unsubscribe = subscribeItems(
      user.uid,
      async (docs) => {
        if (paused.current) return;
        const current = ++sequence;
        const next = new Map<string, CacheEntry>();
        const decrypted = await Promise.all(
          docs.map(async (entry) => {
            const cached = cache.current.get(entry.id);
            const data = entry.encrypted?.data ?? "";
            const item =
              cached && cached.data === data ? cached.item : await decryptDoc(vaultKey, entry);
            next.set(entry.id, { data, item });
            return item;
          }),
        );
        // A newer snapshot may have finished decrypting first.
        if (cancelled || current !== sequence || paused.current) return;
        cache.current = next;
        setItems(sortItems(decrypted));
        setLoading(false);
        setError(null);
      },
      (err) => {
        if (cancelled) return;
        console.error(err);
        setError("Could not load the vault. Check your connection and Firestore rules.");
        setLoading(false);
      },
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [user.uid, vaultKey]);

  const saveItem = useCallback(
    async (data: VaultItemData, id?: string) => {
      const now = new Date().toISOString();
      const previous = id ? itemsRef.current.find((item) => item.id === id) : undefined;
      const passwordKey = PASSWORD_FIELD[data.type];
      const passwordChanged =
        passwordKey &&
        (data.fields[passwordKey] ?? "") !== (previous?.fields[passwordKey] ?? "");

      const record: VaultItemData = {
        ...data,
        title: data.title.trim(),
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
        passwordUpdatedAt: passwordChanged ? now : previous?.passwordUpdatedAt,
      };
      return writeItem(user.uid, vaultKey, record, id);
    },
    [user.uid, vaultKey],
  );

  const deleteItem = useCallback((id: string) => removeItem(user.uid, id), [user.uid]);

  const toggleFavorite = useCallback(
    async (item: VaultItem) => {
      await writeItem(user.uid, vaultKey, { ...itemData(item), favorite: !item.favorite }, item.id);
    },
    [user.uid, vaultKey],
  );

  const readableData = useCallback(
    () =>
      itemsRef.current
        .filter((item) => !item.unreadable)
        .map((item) => ({ id: item.id, data: itemData(item) })),
    [],
  );

  const exportBackup = useCallback(async () => {
    const backup = await buildBackup(
      meta,
      vaultKey,
      readableData().map((entry) => entry.data),
    );
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vault-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [meta, vaultKey, readableData]);

  const importBackup = useCallback(
    async (file: File, passphrase: string) => {
      const backup = parseBackup(await file.text());
      const imported = await decryptBackup(backup, passphrase);
      if (imported.length > 0) await addItems(user.uid, vaultKey, imported);
      return imported.length;
    },
    [user.uid, vaultKey],
  );

  const changeKey = useCallback(
    async (current: string, next: string) => {
      await unlockKey(current, meta.salt, meta.kdf, meta.keyCheck);
      paused.current = true;
      try {
        const result = await rekeyVault(user.uid, readableData(), next);
        onRekeyed(result.meta, result.key);
      } catch (err) {
        paused.current = false;
        throw err;
      }
    },
    [meta, user.uid, readableData, onRekeyed],
  );

  const value = useMemo<VaultContextValue>(
    () => ({
      user,
      items,
      loading,
      error,
      saveItem,
      deleteItem,
      toggleFavorite,
      exportBackup,
      importBackup,
      changeKey,
      lock: onLock,
    }),
    [user, items, loading, error, saveItem, deleteItem, toggleFavorite, exportBackup, importBackup, changeKey, onLock],
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}
