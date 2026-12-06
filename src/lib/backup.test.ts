import { describe, expect, it } from "vitest";

import { buildBackup, decryptBackup, parseBackup } from "@/lib/backup";
import {
  createKeyCheck,
  deriveVaultKey,
  type KdfParams,
  randomBase64,
  WrongKeyError,
} from "@/lib/crypto";
import { emptyItem, type VaultMeta } from "@/types/vault";

const FAST_KDF: KdfParams = { name: "PBKDF2", hash: "SHA-256", iterations: 1000 };

async function vault(passphrase: string) {
  const salt = randomBase64();
  const key = await deriveVaultKey(passphrase, salt, FAST_KDF);
  const meta: VaultMeta = { kdf: FAST_KDF, salt, keyCheck: await createKeyCheck(key) };
  return { key, meta };
}

describe("backup", () => {
  const items = [
    { ...emptyItem("login"), title: "GitHub", fields: { password: "s3cret!" } },
    { ...emptyItem("note"), title: "Recovery codes", notes: "<p>1234</p>" },
  ];

  it("exports and restores with the backup's passphrase", async () => {
    const { key, meta } = await vault("old passphrase");
    const text = JSON.stringify(await buildBackup(meta, key, items));

    expect(text).not.toContain("s3cret!");
    expect(text).not.toContain("GitHub");

    const restored = await decryptBackup(parseBackup(text), "old passphrase");
    expect(restored.map((item) => item.title)).toEqual(["GitHub", "Recovery codes"]);
    expect(restored[0].fields.password).toBe("s3cret!");
  });

  it("rejects the wrong passphrase", async () => {
    const { key, meta } = await vault("right");
    const backup = await buildBackup(meta, key, items);
    await expect(decryptBackup(backup, "wrong")).rejects.toBeInstanceOf(WrongKeyError);
  });

  it("rejects files that are not backups", () => {
    expect(() => parseBackup("not json")).toThrow(/valid JSON/);
    expect(() => parseBackup(JSON.stringify({ hello: "world" }))).toThrow(/not a Secret Vault/);
  });
});
