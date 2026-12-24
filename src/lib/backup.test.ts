import { describe, expect, it } from "vitest";

import {
  attachmentIds,
  buildBackup,
  buildBackupArchive,
  decryptBackup,
  parseBackup,
  readBackupFile,
} from "@/lib/backup";
import {
  createKeyCheck,
  deriveVaultKey,
  type KdfParams,
  randomBase64,
  WrongKeyError,
} from "@/lib/crypto";
import { createZip } from "@/lib/zip";
import { type Attachment, emptyItem, normalizeItem, type VaultMeta } from "@/types/vault";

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

describe("full backup archive", () => {
  const attachment: Attachment = {
    id: "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e",
    name: "passport.pdf",
    mimeType: "application/pdf",
    size: 3,
    key: "a2V5",
    addedAt: "2026-12-24T00:00:00.000Z",
  };
  const items = [
    { ...emptyItem("file"), title: "Passport", attachments: [attachment] },
    { ...emptyItem("login"), title: "Bank", attachments: [attachment] },
  ];

  it("round-trips items and encrypted files", async () => {
    const { key, meta } = await vault("archive passphrase");
    const blob = new Blob([new Uint8Array([1, 2, 3, 4])]);
    const archive = await buildBackupArchive(await buildBackup(meta, key, items), [
      { id: attachment.id, blob },
    ]);

    const { backup, files } = await readBackupFile(archive);
    expect([...files.keys()]).toEqual([attachment.id]);
    expect(new Uint8Array(await files.get(attachment.id)!.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3, 4]),
    );
    const restored = await decryptBackup(backup, "archive passphrase");
    expect(restored[0].attachments).toEqual([attachment]);
    expect(attachmentIds(restored)).toEqual([attachment.id]);
  });

  it("still reads items-only JSON backups", async () => {
    const { key, meta } = await vault("json passphrase");
    const json = new Blob([JSON.stringify(await buildBackup(meta, key, items))]);
    const { backup, files } = await readBackupFile(json);
    expect(files.size).toBe(0);
    expect(await decryptBackup(backup, "json passphrase")).toHaveLength(2);
  });

  it("ignores archive entries that aren't attachment files", async () => {
    const { key, meta } = await vault("p");
    const archive = await createZip([
      { name: "backup.json", data: new Blob([JSON.stringify(await buildBackup(meta, key, items))]) },
      { name: "files/../../evil.bin", data: new Blob(["x"]) },
      { name: "notes.txt", data: new Blob(["x"]) },
    ]);
    expect((await readBackupFile(archive)).files.size).toBe(0);
  });

  it("rejects an archive without backup.json", async () => {
    const archive = await createZip([{ name: "other.json", data: new Blob(["{}"]) }]);
    await expect(readBackupFile(archive)).rejects.toThrow(/backup\.json/);
  });
});

describe("normalizeItem attachments", () => {
  it("defaults to none for older items", () => {
    expect(normalizeItem({ title: "old" }).attachments).toEqual([]);
  });

  it("drops malformed attachments and unsafe ids", () => {
    const good = {
      id: "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e",
      name: "a.txt",
      mimeType: "text/plain",
      size: 1,
      key: "a2V5",
      addedAt: "2026-12-24T00:00:00.000Z",
    };
    const raw = {
      attachments: [good, { ...good, id: "../other-user/file" }, { ...good, size: "1" }, null],
    } as unknown as Parameters<typeof normalizeItem>[0];
    expect(normalizeItem(raw).attachments).toEqual([good]);
  });
});
