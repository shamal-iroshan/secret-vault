/**
 * Minimal ZIP writer/reader for backup archives.
 *
 * Entries are stored uncompressed: everything we put in a backup is already
 * encrypted, so compression would gain nothing. Both sides work on Blobs, so
 * entries are never all held in memory at once: the writer reads one entry at
 * a time to checksum it, and the reader slices entries out of the archive.
 *
 * Not supported (and refused): compression, encryption, ZIP64 (archives over
 * 4 GiB or with more than 65,535 entries).
 */

export type ZipEntry = { name: string; data: Blob };

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_OF_CENTRAL_DIR = 0x06054b50;
const UTF8_FLAG = 1 << 11;
const MAX_32 = 0xffffffff;
const MAX_16 = 0xffff;

export class ZipFormatError extends Error {
  constructor(message = "This is not a valid backup archive.") {
    super(message);
    this.name = "ZipFormatError";
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { time: number; date: number } {
  const year = Math.max(date.getFullYear(), 1980);
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

export async function createZip(entries: ZipEntry[], now = new Date()): Promise<Blob> {
  if (entries.length > MAX_16) throw new ZipFormatError("Too many files for one archive.");
  const encoder = new TextEncoder();
  const stamp = dosDateTime(now);
  const parts: BlobPart[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const size = entry.data.size;
    const crc = crc32(new Uint8Array(await entry.data.arrayBuffer()));
    if (size > MAX_32 || offset > MAX_32) throw new ZipFormatError("Backup is too large (over 4 GiB).");

    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, LOCAL_HEADER, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, UTF8_FLAG, true);
    lv.setUint16(8, 0, true); // stored
    lv.setUint16(10, stamp.time, true);
    lv.setUint16(12, stamp.date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);

    const header = new Uint8Array(46 + name.length);
    const cv = new DataView(header.buffer);
    cv.setUint32(0, CENTRAL_HEADER, true);
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, UTF8_FLAG, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, stamp.time, true);
    cv.setUint16(14, stamp.date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    header.set(name, 46);
    central.push(header);

    parts.push(local, entry.data);
    offset += local.length + size;
  }

  const centralSize = central.reduce((sum, header) => sum + header.length, 0);
  if (offset > MAX_32 || offset + centralSize > MAX_32) {
    throw new ZipFormatError("Backup is too large (over 4 GiB).");
  }
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, END_OF_CENTRAL_DIR, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  return new Blob([...parts, ...central, end], { type: "application/zip" });
}

async function view(blob: Blob, start: number, end: number): Promise<DataView> {
  if (start < 0 || end > blob.size || start > end) throw new ZipFormatError();
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

/** True when the blob starts like a ZIP archive. */
export async function isZip(blob: Blob): Promise<boolean> {
  if (blob.size < 4) return false;
  return (await view(blob, 0, 4)).getUint32(0, true) === LOCAL_HEADER;
}

/** Returns each entry's data as a slice of the archive (nothing is copied). */
export async function readZip(blob: Blob): Promise<Map<string, Blob>> {
  // The end-of-central-directory record is the last 22 bytes plus an optional
  // comment of up to 64 KiB.
  const tailStart = Math.max(0, blob.size - (22 + MAX_16));
  const tail = await view(blob, tailStart, blob.size);
  let eocd = -1;
  for (let index = tail.byteLength - 22; index >= 0; index -= 1) {
    if (tail.getUint32(index, true) === END_OF_CENTRAL_DIR) {
      eocd = index;
      break;
    }
  }
  if (eocd < 0) throw new ZipFormatError();

  const count = tail.getUint16(eocd + 10, true);
  const centralSize = tail.getUint32(eocd + 12, true);
  const centralOffset = tail.getUint32(eocd + 16, true);
  const dir = await view(blob, centralOffset, centralOffset + centralSize);
  const decoder = new TextDecoder();
  const entries = new Map<string, Blob>();

  let pos = 0;
  for (let index = 0; index < count; index += 1) {
    if (pos + 46 > dir.byteLength || dir.getUint32(pos, true) !== CENTRAL_HEADER) {
      throw new ZipFormatError();
    }
    const flags = dir.getUint16(pos + 8, true);
    const method = dir.getUint16(pos + 10, true);
    const size = dir.getUint32(pos + 20, true);
    const nameLength = dir.getUint16(pos + 28, true);
    const extraLength = dir.getUint16(pos + 30, true);
    const commentLength = dir.getUint16(pos + 32, true);
    const localOffset = dir.getUint32(pos + 42, true);
    if (pos + 46 + nameLength > dir.byteLength) throw new ZipFormatError();
    const name = decoder.decode(
      new Uint8Array(dir.buffer, dir.byteOffset + pos + 46, nameLength),
    );
    pos += 46 + nameLength + extraLength + commentLength;

    if (name.endsWith("/")) continue; // directory entry
    if (method !== 0 || flags & 1) {
      throw new ZipFormatError("This archive was re-packed or compressed. Use the original backup file.");
    }
    const local = await view(blob, localOffset, localOffset + 30);
    if (local.getUint32(0, true) !== LOCAL_HEADER) throw new ZipFormatError();
    const dataStart =
      localOffset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
    if (dataStart + size > blob.size) throw new ZipFormatError();
    entries.set(name, blob.slice(dataStart, dataStart + size));
  }
  return entries;
}
