import {
  createKeyCheck,
  decryptJson,
  encryptJson,
  type EncryptedPayload,
  type KdfParams,
  unlockKey,
} from "@/lib/crypto";
import { createZip, isZip, readZip, ZipFormatError } from "@/lib/zip";
import { isAttachmentId, normalizeItem, type VaultItemData, type VaultMeta } from "@/types/vault";

/**
 * Encrypted backup file. It carries the KDF params, salt and key check so it
 * can be restored with the passphrase that was active when it was exported —
 * even after the vault key has been changed.
 */
export type BackupFile = {
  format: "secret-vault-backup";
  version: 1;
  exportedAt: string;
  kdf: KdfParams;
  salt: string;
  keyCheck: EncryptedPayload;
  items: EncryptedPayload[];
};

export async function buildBackup(
  meta: VaultMeta,
  key: CryptoKey,
  items: VaultItemData[],
): Promise<BackupFile> {
  return {
    format: "secret-vault-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    kdf: meta.kdf,
    salt: meta.salt,
    // Fresh key check so the file is self-verifying.
    keyCheck: await createKeyCheck(key),
    items: await Promise.all(items.map((item) => encryptJson(key, item))),
  };
}

function isPayload(value: unknown): value is EncryptedPayload {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as EncryptedPayload).iv === "string" &&
    typeof (value as EncryptedPayload).data === "string"
  );
}

export function parseBackup(text: string): BackupFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  const file = parsed as Partial<BackupFile>;
  if (
    file?.format !== "secret-vault-backup" ||
    file.version !== 1 ||
    typeof file.salt !== "string" ||
    file.kdf?.name !== "PBKDF2" ||
    typeof file.kdf.iterations !== "number" ||
    !isPayload(file.keyCheck) ||
    !Array.isArray(file.items) ||
    !file.items.every(isPayload)
  ) {
    throw new Error("This is not a Secret Vault backup file.");
  }
  return file as BackupFile;
}

/** Throws WrongKeyError if the passphrase doesn't match the backup. */
export async function decryptBackup(
  backup: BackupFile,
  passphrase: string,
): Promise<VaultItemData[]> {
  const key = await unlockKey(passphrase, backup.salt, backup.kdf, backup.keyCheck);
  return Promise.all(
    backup.items.map(async (payload) =>
      normalizeItem(await decryptJson<Partial<VaultItemData>>(key, payload)),
    ),
  );
}

// ---------------------------------------------------------------------------
// Full backups (.zip)
// ---------------------------------------------------------------------------
// A full backup is a ZIP archive holding the same `backup.json` as an items-only
// backup, plus every attached file exactly as it is stored (still encrypted
// with its own key, which only exists inside the encrypted items):
//
//   backup.json
//   files/<attachment id>.bin

export const BACKUP_JSON = "backup.json";
const FILE_PREFIX = "files/";
const FILE_SUFFIX = ".bin";

export type BackupBundle = {
  backup: BackupFile;
  /** Encrypted file blobs by attachment id (empty for a JSON backup). */
  files: Map<string, Blob>;
};

export function buildBackupArchive(
  backup: BackupFile,
  files: Array<{ id: string; blob: Blob }>,
): Promise<Blob> {
  return createZip([
    { name: BACKUP_JSON, data: new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }) },
    ...files.map((file) => ({ name: `${FILE_PREFIX}${file.id}${FILE_SUFFIX}`, data: file.blob })),
  ]);
}

/** Reads either an items-only `.json` backup or a full `.zip` backup. */
export async function readBackupFile(file: Blob): Promise<BackupBundle> {
  if (!(await isZip(file))) return { backup: parseBackup(await file.text()), files: new Map() };

  let entries: Map<string, Blob>;
  try {
    entries = await readZip(file);
  } catch (err) {
    throw err instanceof ZipFormatError ? err : new ZipFormatError();
  }
  const json = entries.get(BACKUP_JSON);
  if (!json) throw new Error("This archive has no backup.json, so it isn't a Secret Vault backup.");

  const files = new Map<string, Blob>();
  for (const [name, blob] of entries) {
    if (!name.startsWith(FILE_PREFIX) || !name.endsWith(FILE_SUFFIX)) continue;
    const id = name.slice(FILE_PREFIX.length, -FILE_SUFFIX.length);
    if (isAttachmentId(id)) files.set(id, blob);
  }
  return { backup: parseBackup(await json.text()), files };
}

/** Every distinct attachment id referenced by these items. */
export function attachmentIds(items: VaultItemData[]): string[] {
  return [...new Set(items.flatMap((item) => item.attachments.map((file) => file.id)))];
}
