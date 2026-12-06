import {
  createKeyCheck,
  decryptJson,
  encryptJson,
  type EncryptedPayload,
  type KdfParams,
  unlockKey,
} from "@/lib/crypto";
import { normalizeItem, type VaultItemData, type VaultMeta } from "@/types/vault";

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
