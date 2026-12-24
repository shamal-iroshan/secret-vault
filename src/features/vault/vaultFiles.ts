/**
 * Encrypted file storage (Supabase Storage, private bucket `vault-files`).
 *
 * Objects live at `<user id>/<attachment id>` and contain only ciphertext,
 * always uploaded as `application/octet-stream`, so the server learns neither
 * the file's name nor its type. Storage RLS limits the bucket to the vault
 * owner's own folder.
 */
import { decryptFile, encryptFile } from "@/lib/crypto";
import { supabase } from "@/lib/supabase";
import { type Attachment, isAttachmentId } from "@/types/vault";

export const FILES_BUCKET = "vault-files";
/** Per-file limit (plaintext). The bucket allows a little more for overhead. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export class FileTooLargeError extends Error {
  fileName: string;

  constructor(fileName: string) {
    super(`“${fileName}” is larger than 25 MB.`);
    this.name = "FileTooLargeError";
    this.fileName = fileName;
  }
}

/** The encrypted file is not in storage (deleted, or never restored). */
export class FileMissingError extends Error {
  constructor() {
    super("This file isn't in storage. Restore a full backup to bring it back.");
    this.name = "FileMissingError";
  }
}

const bucket = () => supabase.storage.from(FILES_BUCKET);

function objectPath(uid: string, id: string): string {
  if (!isAttachmentId(id)) throw new Error("Invalid attachment id.");
  return `${uid}/${id}`;
}

type StorageErrorLike = { statusCode?: string | number; status?: number; message?: string };

function isStatus(error: unknown, code: number): boolean {
  const e = error as StorageErrorLike | null;
  return Number(e?.statusCode) === code || e?.status === code;
}

function isAlreadyExists(error: unknown): boolean {
  return isStatus(error, 409) || /already exists/i.test((error as StorageErrorLike)?.message ?? "");
}

/**
 * Uploads ciphertext. Returns "exists" if an object with this id is already
 * stored: ids are random UUIDs, so it holds the same encrypted file.
 */
export async function uploadEncryptedBlob(
  uid: string,
  id: string,
  blob: Blob,
): Promise<"uploaded" | "exists"> {
  const { error } = await bucket().upload(objectPath(uid, id), blob, {
    contentType: "application/octet-stream",
    upsert: false,
  });
  if (!error) return "uploaded";
  if (isAlreadyExists(error)) return "exists";
  throw error;
}

/** Encrypts a file in the browser and uploads it. */
export async function uploadAttachment(uid: string, file: File): Promise<Attachment> {
  if (file.size > MAX_FILE_BYTES) throw new FileTooLargeError(file.name);
  const id = crypto.randomUUID();
  const { key, blob } = await encryptFile(await file.arrayBuffer(), id);
  await uploadEncryptedBlob(uid, id, new Blob([blob]));
  return {
    id,
    name: file.name || "file",
    mimeType: file.type || "application/octet-stream",
    size: file.size,
    key,
    addedAt: new Date().toISOString(),
  };
}

/** Downloads the ciphertext as stored (used for backups). */
export async function downloadEncryptedBlob(uid: string, id: string): Promise<Blob> {
  const { data, error } = await bucket().download(objectPath(uid, id));
  if (error) {
    if (isStatus(error, 404) || isStatus(error, 400)) throw new FileMissingError();
    throw error;
  }
  return data;
}

/** Downloads and decrypts an attachment. */
export async function openAttachment(uid: string, attachment: Attachment): Promise<Blob> {
  const encrypted = await downloadEncryptedBlob(uid, attachment.id);
  const plain = await decryptFile(attachment.key, await encrypted.arrayBuffer(), attachment.id);
  return new Blob([plain], { type: attachment.mimeType || "application/octet-stream" });
}

export async function deleteEncryptedBlobs(uid: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  // The API accepts up to 1000 paths per call.
  for (let start = 0; start < ids.length; start += 1000) {
    const paths = ids.slice(start, start + 1000).map((id) => objectPath(uid, id));
    const { error } = await bucket().remove(paths);
    if (error) throw error;
  }
}

export type StoredFile = { id: string; createdAt: string | null };

/** Every object in this user's folder. */
export async function listStoredFiles(uid: string): Promise<StoredFile[]> {
  const files: StoredFile[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await bucket().list(uid, { limit: pageSize, offset });
    if (error) throw error;
    for (const entry of data) {
      if (isAttachmentId(entry.name)) files.push({ id: entry.name, createdAt: entry.created_at ?? null });
    }
    if (data.length < pageSize) return files;
  }
}
