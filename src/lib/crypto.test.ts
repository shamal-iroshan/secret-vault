import { describe, expect, it } from "vitest";

import {
  createKeyCheck,
  decryptJson,
  deriveVaultKey,
  encryptJson,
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
