/**
 * Client-side encryption. The passphrase and derived key never leave the
 * browser; the database only ever sees `{ iv, data }` ciphertext.
 *
 *   key  = PBKDF2-SHA256(passphrase, salt, iterations) -> AES-256-GCM
 *   blob = AES-GCM(key, random 96-bit IV, JSON)
 */

export type EncryptedPayload = {
  iv: string;
  data: string;
};

export type KdfParams = {
  name: "PBKDF2";
  hash: "SHA-256";
  iterations: number;
};

/** OWASP 2023+ recommendation for PBKDF2-HMAC-SHA256. */
export const DEFAULT_KDF: KdfParams = {
  name: "PBKDF2",
  hash: "SHA-256",
  iterations: 600_000,
};

/** Minimum length for a new encryption key (passphrase). */
export const MIN_KEY_LENGTH = 12;

export const KEY_CHECK_TEXT = "secret-vault-key-check-v2";

export class WrongKeyError extends Error {
  constructor() {
    super("Wrong encryption key");
    this.name = "WrongKeyError";
  }
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: ArrayBuffer | Uint8Array): string {
  const byteArray = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  let binary = "";
  for (let index = 0; index < byteArray.length; index += 1) {
    binary += String.fromCharCode(byteArray[index]);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
}

export function randomBase64(length = 16): string {
  return bytesToBase64(crypto.getRandomValues(new Uint8Array(length)));
}

export async function deriveVaultKey(
  passphrase: string,
  saltBase64: string,
  kdf: KdfParams = DEFAULT_KDF,
): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: base64ToArrayBuffer(saltBase64),
      iterations: kdf.iterations,
      hash: kdf.hash,
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptText(
  key: CryptoKey,
  text: string,
): Promise<EncryptedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(text),
  );
  return { iv: bytesToBase64(iv), data: bytesToBase64(encrypted) };
}

export async function decryptText(
  key: CryptoKey,
  payload: EncryptedPayload,
): Promise<string> {
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToArrayBuffer(payload.iv) },
    key,
    base64ToArrayBuffer(payload.data),
  );
  return decoder.decode(decrypted);
}

export async function encryptJson(
  key: CryptoKey,
  value: unknown,
): Promise<EncryptedPayload> {
  return encryptText(key, JSON.stringify(value));
}

export async function decryptJson<T>(
  key: CryptoKey,
  payload: EncryptedPayload,
): Promise<T> {
  return JSON.parse(await decryptText(key, payload)) as T;
}

export function createKeyCheck(key: CryptoKey): Promise<EncryptedPayload> {
  return encryptText(key, KEY_CHECK_TEXT);
}

/** Derives the key and verifies it against the stored key check. */
export async function unlockKey(
  passphrase: string,
  salt: string,
  kdf: KdfParams,
  keyCheck: EncryptedPayload,
): Promise<CryptoKey> {
  const key = await deriveVaultKey(passphrase, salt, kdf);
  try {
    if ((await decryptText(key, keyCheck)) === KEY_CHECK_TEXT) return key;
  } catch {
    // AES-GCM auth tag mismatch -> wrong key
  }
  throw new WrongKeyError();
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------
// Every file gets its own random AES-256-GCM key. That key lives inside the
// (vault-key-encrypted) item, so changing the vault key never touches files.
//
//   blob = [version 0x01][12-byte IV][AES-GCM(fileKey, IV, bytes, aad = file id)]
//
// The file id is bound as additional data, so a blob can't be swapped for
// another attachment's blob without decryption failing.

const FILE_FORMAT_V1 = 1;
const FILE_HEADER_BYTES = 1 + 12;

export class FileDecryptError extends Error {
  constructor() {
    super("The file could not be decrypted. It may be corrupted.");
    this.name = "FileDecryptError";
  }
}

export async function encryptFile(
  bytes: ArrayBuffer,
  fileId: string,
): Promise<{ key: string; blob: Uint8Array<ArrayBuffer> }> {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
    "encrypt",
    "decrypt",
  ]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(fileId) },
    key,
    bytes,
  );
  const blob = new Uint8Array(FILE_HEADER_BYTES + ciphertext.byteLength);
  blob[0] = FILE_FORMAT_V1;
  blob.set(iv, 1);
  blob.set(new Uint8Array(ciphertext), FILE_HEADER_BYTES);
  const rawKey = await crypto.subtle.exportKey("raw", key);
  return { key: bytesToBase64(rawKey), blob };
}

export async function decryptFile(
  keyBase64: string,
  blob: ArrayBuffer,
  fileId: string,
): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(blob);
  if (bytes.length < FILE_HEADER_BYTES || bytes[0] !== FILE_FORMAT_V1) {
    throw new FileDecryptError();
  }
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      base64ToArrayBuffer(keyBase64),
      "AES-GCM",
      false,
      ["decrypt"],
    );
    return await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: bytes.slice(1, FILE_HEADER_BYTES),
        additionalData: encoder.encode(fileId),
      },
      key,
      bytes.slice(FILE_HEADER_BYTES),
    );
  } catch {
    throw new FileDecryptError();
  }
}
