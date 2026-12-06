import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";

import {
  createKeyCheck,
  DEFAULT_KDF,
  deriveVaultKey,
  encryptJson,
  type EncryptedPayload,
  randomBase64,
} from "@/lib/crypto";
import { db } from "@/lib/firebase";
import type { StoredItem, VaultItemData, VaultMeta } from "@/types/vault";

const vaultRef = (uid: string) => doc(db, "vaults", uid);
const itemsRef = (uid: string) => collection(db, "vaults", uid, "items");
const itemRef = (uid: string, id: string) => doc(db, "vaults", uid, "items", id);

export async function loadVaultMeta(uid: string): Promise<VaultMeta | null> {
  const snapshot = await getDoc(vaultRef(uid));
  if (!snapshot.exists()) return null;
  const { kdf, salt, keyCheck } = snapshot.data() as VaultMeta;
  return { kdf, salt, keyCheck };
}

/** Derives a fresh key (new random salt) for a passphrase. */
export async function newKey(passphrase: string): Promise<{ meta: VaultMeta; key: CryptoKey }> {
  const salt = randomBase64(16);
  const key = await deriveVaultKey(passphrase, salt, DEFAULT_KDF);
  return { key, meta: { kdf: DEFAULT_KDF, salt, keyCheck: await createKeyCheck(key) } };
}

export async function createVault(uid: string, passphrase: string) {
  const result = await newKey(passphrase);
  await setDoc(vaultRef(uid), {
    ...result.meta,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return result;
}

export type EncryptedDoc = { id: string; encrypted?: EncryptedPayload };

export function subscribeItems(
  uid: string,
  onChange: (docs: EncryptedDoc[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    itemsRef(uid),
    (snapshot) =>
      onChange(
        snapshot.docs.map((entry) => ({
          id: entry.id,
          encrypted: (entry.data() as Partial<StoredItem>).encrypted,
        })),
      ),
    onError,
  );
}

export async function writeItem(
  uid: string,
  key: CryptoKey,
  data: VaultItemData,
  id?: string,
): Promise<string> {
  const encrypted = await encryptJson(key, data);
  if (id) {
    await updateDoc(itemRef(uid, id), { encrypted, v: 1, updatedAt: serverTimestamp() });
    return id;
  }
  const created = await addDoc(itemsRef(uid), {
    encrypted,
    v: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return created.id;
}

export async function addItems(uid: string, key: CryptoKey, items: VaultItemData[]) {
  const batch = writeBatch(db);
  for (const item of items) {
    batch.set(doc(itemsRef(uid)), {
      encrypted: await encryptJson(key, item),
      v: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function removeItem(uid: string, id: string) {
  await deleteDoc(itemRef(uid, id));
}

/**
 * Re-encrypts every item with a new key and swaps the vault's salt/key check,
 * all in one atomic batch so the vault is never left half re-keyed.
 */
export async function rekeyVault(
  uid: string,
  items: Array<{ id: string; data: VaultItemData }>,
  newPassphrase: string,
) {
  const result = await newKey(newPassphrase);
  const batch = writeBatch(db);
  for (const item of items) {
    batch.update(itemRef(uid, item.id), {
      encrypted: await encryptJson(result.key, item.data),
      updatedAt: serverTimestamp(),
    });
  }
  batch.update(vaultRef(uid), { ...result.meta, updatedAt: serverTimestamp() });
  await batch.commit();
  return result;
}
