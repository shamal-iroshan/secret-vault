import { describe, expect, it } from "vitest";

import { crc32, createZip, isZip, readZip, ZipFormatError } from "@/lib/zip";

const text = (value: string) => new Blob([value]);

describe("zip", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it("round-trips entries, including binary data and UTF-8 names", async () => {
    const binary = Uint8Array.from({ length: 70_000 }, (_, i) => (i * 31 + 7) % 256);
    const zip = await createZip([
      { name: "backup.json", data: text('{"a":1}') },
      { name: "files/ünïcode.bin", data: new Blob([binary]) },
      { name: "empty.bin", data: new Blob([]) },
    ]);

    expect(await isZip(zip)).toBe(true);
    const entries = await readZip(zip);
    expect([...entries.keys()]).toEqual(["backup.json", "files/ünïcode.bin", "empty.bin"]);
    expect(await entries.get("backup.json")!.text()).toBe('{"a":1}');
    expect(new Uint8Array(await entries.get("files/ünïcode.bin")!.arrayBuffer())).toEqual(binary);
    expect(entries.get("empty.bin")!.size).toBe(0);
  });

  it("handles an empty archive", async () => {
    expect((await readZip(await createZip([]))).size).toBe(0);
  });

  it("rejects things that aren't ZIP archives", async () => {
    expect(await isZip(text('{"format":"secret-vault-backup"}'))).toBe(false);
    await expect(readZip(text("PK\u0003\u0004 truncated"))).rejects.toBeInstanceOf(ZipFormatError);
  });

  it("refuses compressed entries", async () => {
    const zip = new Uint8Array(await (await createZip([{ name: "a", data: text("x") }])).arrayBuffer());
    // Flip the central directory's compression method to deflate (8).
    const view = new DataView(zip.buffer);
    const central = zip.length - 22 - (46 + 1);
    view.setUint16(central + 10, 8, true);
    await expect(readZip(new Blob([zip]))).rejects.toThrow(/compressed/);
  });
});
