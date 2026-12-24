import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";

import {
  type BackupKind,
  type ProgressFn,
  VaultContext,
  type VaultContextValue,
} from "@/features/vault/vault-context";
import {
  addItems,
  type EncryptedDoc,
  rekeyVault,
  removeItem,
  subscribeItems,
  writeItem,
} from "@/features/vault/vaultApi";
import {
  deleteEncryptedBlobs,
  downloadEncryptedBlob,
  FileMissingError,
  listStoredFiles,
  openAttachment as openStoredAttachment,
  uploadAttachment,
  uploadEncryptedBlob,
} from "@/features/vault/vaultFiles";
import {
  attachmentIds,
  buildBackup,
  buildBackupArchive,
  decryptBackup,
  readBackupFile,
} from "@/lib/backup";
import { decryptJson, unlockKey } from "@/lib/crypto";
import {
  type Attachment,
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

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Give the browser a moment to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const today = () => new Date().toISOString().slice(0, 10);

/** Files uploaded this recently are never treated as unused (a save may be in flight). */
const CLEANUP_GRACE_MS = 60 * 60 * 1000;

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
      user.id,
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
        setError("Could not load the vault. Check your connection and database policies.");
        setLoading(false);
      },
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [user.id, vaultKey]);

  /** Attachment ids still used by any item other than `exceptId`. */
  const idsInUse = useCallback((exceptId?: string) => {
    const ids = new Set<string>();
    for (const item of itemsRef.current) {
      if (item.id !== exceptId) item.attachments.forEach((file) => ids.add(file.id));
    }
    return ids;
  }, []);

  /** Best effort: a failure only leaves an orphan, which cleanup can remove later. */
  const discardBlobs = useCallback(
    async (ids: string[], exceptId?: string) => {
      const inUse = idsInUse(exceptId);
      const unused = ids.filter((fileId) => !inUse.has(fileId));
      try {
        await deleteEncryptedBlobs(user.id, unused);
      } catch (err) {
        console.warn("Could not delete stored files", err);
      }
    },
    [user.id, idsInUse],
  );

  const saveItem = useCallback(
    async (data: VaultItemData, id?: string, newFiles: File[] = []) => {
      const now = new Date().toISOString();
      const previous = id ? itemsRef.current.find((item) => item.id === id) : undefined;
      const passwordKey = PASSWORD_FIELD[data.type];
      const passwordChanged =
        passwordKey &&
        (data.fields[passwordKey] ?? "") !== (previous?.fields[passwordKey] ?? "");

      const uploaded: Attachment[] = [];
      try {
        for (const file of newFiles) uploaded.push(await uploadAttachment(user.id, file));

        const record: VaultItemData = {
          ...data,
          title: data.title.trim(),
          attachments: [...data.attachments, ...uploaded],
          createdAt: previous?.createdAt ?? now,
          updatedAt: now,
          passwordUpdatedAt: passwordChanged ? now : previous?.passwordUpdatedAt,
        };
        const savedId = await writeItem(user.id, vaultKey, record, id);

        const kept = new Set(record.attachments.map((file) => file.id));
        const removed = (previous?.attachments ?? [])
          .map((file) => file.id)
          .filter((fileId) => !kept.has(fileId));
        if (removed.length > 0) void discardBlobs(removed, savedId);
        return savedId;
      } catch (err) {
        if (uploaded.length > 0) void discardBlobs(uploaded.map((file) => file.id));
        throw err;
      }
    },
    [user.id, vaultKey, discardBlobs],
  );

  const deleteItem = useCallback(
    async (id: string) => {
      const item = itemsRef.current.find((entry) => entry.id === id);
      await removeItem(user.id, id);
      if (item?.attachments.length) {
        await discardBlobs(item.attachments.map((file) => file.id), id);
      }
    },
    [user.id, discardBlobs],
  );

  const openAttachment = useCallback(
    (attachment: Attachment) => openStoredAttachment(user.id, attachment),
    [user.id],
  );

  const toggleFavorite = useCallback(
    async (item: VaultItem) => {
      await writeItem(user.id, vaultKey, { ...itemData(item), favorite: !item.favorite }, item.id);
    },
    [user.id, vaultKey],
  );

  const readableData = useCallback(
    () =>
      itemsRef.current
        .filter((item) => !item.unreadable)
        .map((item) => ({ id: item.id, data: itemData(item) })),
    [],
  );

  const exportBackup = useCallback(
    async (kind: BackupKind, onProgress?: ProgressFn) => {
      const data = readableData().map((entry) => entry.data);
      const backup = await buildBackup(meta, vaultKey, data);

      if (kind === "items") {
        const json = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
        saveBlob(json, `vault-backup-${today()}.json`);
        return { items: data.length, files: 0, missingFiles: 0 };
      }

      const ids = attachmentIds(data);
      const files: Array<{ id: string; blob: Blob }> = [];
      let missingFiles = 0;
      onProgress?.(0, ids.length);
      for (const [index, fileId] of ids.entries()) {
        try {
          files.push({ id: fileId, blob: await downloadEncryptedBlob(user.id, fileId) });
        } catch (err) {
          if (!(err instanceof FileMissingError)) throw err;
          missingFiles += 1;
        }
        onProgress?.(index + 1, ids.length);
      }
      saveBlob(await buildBackupArchive(backup, files), `vault-backup-${today()}.zip`);
      return { items: data.length, files: files.length, missingFiles };
    },
    [meta, vaultKey, readableData, user.id],
  );

  const importBackup = useCallback(
    async (file: File, passphrase: string, onProgress?: ProgressFn) => {
      const { backup, files } = await readBackupFile(file);
      const imported = await decryptBackup(backup, passphrase);

      // Restore files first, so items never point at files that aren't there yet.
      const ids = attachmentIds(imported);
      let restored = 0;
      let missingFiles = 0;
      onProgress?.(0, ids.length);
      for (const [index, fileId] of ids.entries()) {
        const blob = files.get(fileId);
        if (blob) {
          await uploadEncryptedBlob(user.id, fileId, blob);
          restored += 1;
        } else {
          missingFiles += 1;
        }
        onProgress?.(index + 1, ids.length);
      }

      if (imported.length > 0) await addItems(user.id, vaultKey, imported);
      return { items: imported.length, files: restored, missingFiles };
    },
    [user.id, vaultKey],
  );

  const cleanUpFiles = useCallback(async () => {
    if (itemsRef.current.some((item) => item.unreadable)) {
      throw new Error(
        "Some items can't be decrypted, so it isn't safe to tell which files are unused.",
      );
    }
    const inUse = idsInUse();
    const cutoff = Date.now() - CLEANUP_GRACE_MS;
    const unused = (await listStoredFiles(user.id))
      .filter((file) => !inUse.has(file.id))
      .filter((file) => !file.createdAt || Date.parse(file.createdAt) < cutoff)
      .map((file) => file.id);
    await deleteEncryptedBlobs(user.id, unused);
    return unused.length;
  }, [user.id, idsInUse]);

  const changeKey = useCallback(
    async (current: string, next: string) => {
      await unlockKey(current, meta.salt, meta.kdf, meta.keyCheck);
      paused.current = true;
      try {
        const result = await rekeyVault(user.id, readableData(), next);
        onRekeyed(result.meta, result.key);
      } catch (err) {
        paused.current = false;
        throw err;
      }
    },
    [meta, user.id, readableData, onRekeyed],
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
      openAttachment,
      exportBackup,
      importBackup,
      cleanUpFiles,
      changeKey,
      lock: onLock,
    }),
    [
      user,
      items,
      loading,
      error,
      saveItem,
      deleteItem,
      toggleFavorite,
      openAttachment,
      exportBackup,
      importBackup,
      cleanUpFiles,
      changeKey,
      onLock,
    ],
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}
