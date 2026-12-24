import { describe, expect, it } from "vitest";

import {
  createKeyCheck,
  decryptFile,
  decryptJson,
  deriveVaultKey,
  encryptFile,
  encryptJson,
  FileDecryptError,
  type KdfParams,
  randomBase64,
  unlockKey,
  WrongKeyError,
} from "@/lib/crypto";

// Low iteration count keeps tests fast; production uses DEFAULT_KDF.
const FAST_KDF: KdfParams = { name: "PBKDF2", hash: "SHA-256", iterations: 1000 };

describe("crypto", () => {
  it("round-trips JSON with the right key", async () => {
    const salt = randomBase64();
    const key = await deriveVaultKey("correct horse", salt, FAST_KDF);
    const payload = await encryptJson(key, { secret: "hunter2", n: 1 });

    expect(payload.data).not.toContain("hunter2");
    expect(await decryptJson(key, payload)).toEqual({ secret: "hunter2", n: 1 });
  });

  it("uses a fresh IV for every encryption", async () => {
    const key = await deriveVaultKey("k", randomBase64(), FAST_KDF);
    const a = await encryptJson(key, "same");
    const b = await encryptJson(key, "same");
    expect(a.iv).not.toBe(b.iv);
    expect(a.data).not.toBe(b.data);
  });

  it("unlockKey accepts the right passphrase and rejects a wrong one", async () => {
    const salt = randomBase64();
    const keyCheck = await createKeyCheck(await deriveVaultKey("right", salt, FAST_KDF));

    await expect(unlockKey("right", salt, FAST_KDF, keyCheck)).resolves.toBeDefined();
    await expect(unlockKey("wrong", salt, FAST_KDF, keyCheck)).rejects.toBeInstanceOf(
      WrongKeyError,
    );
  });

  it("a different salt yields a different key", async () => {
    const keyCheck = await createKeyCheck(
      await deriveVaultKey("same", randomBase64(), FAST_KDF),
    );
    await expect(
      unlockKey("same", randomBase64(), FAST_KDF, keyCheck),
    ).rejects.toBeInstanceOf(WrongKeyError);
  });
});

describe("file encryption", () => {
  const id = "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e";
  const bytes = () => new TextEncoder().encode("top secret file contents").buffer;

  it("round-trips with a fresh key per file", async () => {
    const a = await encryptFile(bytes(), id);
    const b = await encryptFile(bytes(), id);
    expect(a.key).not.toBe(b.key);
    expect(new TextDecoder().decode(a.blob)).not.toContain("top secret");

    const plain = await decryptFile(a.key, a.blob.buffer, id);
    expect(new TextDecoder().decode(plain)).toBe("top secret file contents");
  });

  it("fails with the wrong key, the wrong file id, or tampered bytes", async () => {
    const { key, blob } = await encryptFile(bytes(), id);
    const other = await encryptFile(bytes(), id);

    await expect(decryptFile(other.key, blob.buffer, id)).rejects.toBeInstanceOf(FileDecryptError);
    await expect(
      decryptFile(key, blob.buffer, "00000000-0000-4000-8000-000000000000"),
    ).rejects.toBeInstanceOf(FileDecryptError);

    const tampered = blob.slice();
    tampered[tampered.length - 1] ^= 1;
    await expect(decryptFile(key, tampered.buffer, id)).rejects.toBeInstanceOf(FileDecryptError);
    await expect(decryptFile(key, new ArrayBuffer(4), id)).rejects.toBeInstanceOf(FileDecryptError);
  });
});
