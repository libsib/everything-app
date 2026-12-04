/**
 * Reads .zip archives straight from disk, chunk by chunk: the central directory
 * is parsed first so sizes and flags are known before anything is inflated.
 * Pure logic — file access comes in through `ByteSource`.
 */
import { Inflate, strFromU8 } from 'fflate';

import { isJunkEntry, safeEntryPath } from './names';

/** Random-access reads from the archive file. */
export type ByteSource = {
  size: number;
  read: (offset: number, length: number) => Promise<Uint8Array>;
};

export type ZipItem = {
  /** Sanitised relative path, e.g. `photos/a.jpg`. */
  path: string;
  /** File name without folders. */
  name: string;
  /** Folder prefix with trailing slash, or '' for the root. */
  folder: string;
  size: number;
  compressedSize: number;
  method: number;
  encrypted: boolean;
  /** Offset of the local file header. */
  offset: number;
};

export type ZipIndex = {
  items: ZipItem[];
  totalSize: number;
  encryptedCount: number;
  /** Entries dropped because their path was unsafe (Zip Slip). */
  unsafeCount: number;
};

export const MAX_TOTAL_BYTES = 1024 ** 3;
export const MAX_ENTRY_BYTES = 500 * 1024 ** 2;
const CHUNK = 1024 * 1024;
const INFLATE_STEP = 64 * 1024;

const SIG_EOCD = 0x06054b50;
const SIG_EOCD64 = 0x06064b50;
const SIG_EOCD64_LOCATOR = 0x07064b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;
const U32_MAX = 0xffffffff;

/** Error with a message that is safe to show to the user. */
export class ZipError extends Error {}

const NOT_A_ZIP = 'This doesn’t look like a valid zip file.';

function view(bytes: Uint8Array) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    u16: (o: number) => dv.getUint16(o, true),
    u32: (o: number) => dv.getUint32(o, true),
    u64: (o: number) => dv.getUint32(o, true) + dv.getUint32(o + 4, true) * 2 ** 32,
  };
}

function decodeName(bytes: Uint8Array, utf8Flag: boolean): string {
  const s = strFromU8(bytes);
  // Many tools write UTF-8 without setting the flag; fall back to Latin-1 only if it isn't.
  return utf8Flag || !s.includes('�') ? s : strFromU8(bytes, true);
}

/** Locates the central directory (supports ZIP64 archives). */
async function findCentralDirectory(src: ByteSource) {
  const tailLen = Math.min(src.size, 22 + 0xffff);
  const tailStart = src.size - tailLen;
  const tail = await src.read(tailStart, tailLen);
  const t = view(tail);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (t.u32(i) === SIG_EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError(NOT_A_ZIP);

  let count = t.u16(eocd + 10);
  let cdSize = t.u32(eocd + 12);
  let cdOffset = t.u32(eocd + 16);
  if (count === 0xffff || cdSize === U32_MAX || cdOffset === U32_MAX) {
    const loc = eocd - 20;
    if (loc >= 0 && t.u32(loc) === SIG_EOCD64_LOCATOR) {
      const rec = await src.read(t.u64(loc + 8), 56);
      const r = view(rec);
      if (rec.length < 56 || r.u32(0) !== SIG_EOCD64) throw new ZipError(NOT_A_ZIP);
      count = r.u64(32);
      cdSize = r.u64(40);
      cdOffset = r.u64(48);
    }
  }
  if (cdOffset + cdSize > src.size) throw new ZipError(NOT_A_ZIP);
  return { count, cdSize, cdOffset };
}

/** Lists the archive's files. Throws `ZipError` for malformed or too-large archives. */
export async function readZipIndex(src: ByteSource): Promise<ZipIndex> {
  const { count, cdSize, cdOffset } = await findCentralDirectory(src);
  const cd = await src.read(cdOffset, cdSize);
  const v = view(cd);
  const items: ZipItem[] = [];
  let totalSize = 0;
  let encryptedCount = 0;
  let unsafeCount = 0;

  let p = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > cd.length || v.u32(p) !== SIG_CENTRAL) throw new ZipError(NOT_A_ZIP);
    const flags = v.u16(p + 8);
    const method = v.u16(p + 10);
    let compressedSize = v.u32(p + 20);
    let size = v.u32(p + 24);
    const nameLen = v.u16(p + 28);
    const extraLen = v.u16(p + 30);
    const commentLen = v.u16(p + 32);
    let offset = v.u32(p + 42);
    const nameStart = p + 46;
    if (nameStart + nameLen + extraLen > cd.length) throw new ZipError(NOT_A_ZIP);
    const rawName = decodeName(cd.subarray(nameStart, nameStart + nameLen), (flags & 0x800) !== 0);

    // ZIP64 extra field: 64-bit values for whichever fields are 0xFFFFFFFF, in this order.
    for (let e = nameStart + nameLen; e + 4 <= nameStart + nameLen + extraLen;) {
      const id = v.u16(e);
      const len = v.u16(e + 2);
      if (id === 0x0001) {
        let q = e + 4;
        if (size === U32_MAX) {
          size = v.u64(q);
          q += 8;
        }
        if (compressedSize === U32_MAX) {
          compressedSize = v.u64(q);
          q += 8;
        }
        if (offset === U32_MAX) offset = v.u64(q);
      }
      e += 4 + len;
    }
    p = nameStart + nameLen + extraLen + commentLen;

    const isDir = rawName.endsWith('/') || rawName.endsWith('\\');
    if (isDir) continue;
    const path = safeEntryPath(rawName);
    if (!path) {
      unsafeCount++;
      continue;
    }
    if (isJunkEntry(path)) continue;

    if (size > MAX_ENTRY_BYTES) {
      throw new ZipError(
        `“${path}” would unpack to more than 500 MB. Refusing to open it to protect your device.`,
      );
    }
    totalSize += size;
    if (totalSize > MAX_TOTAL_BYTES) {
      throw new ZipError('This zip would unpack to more than 1 GB. Refusing to open it.');
    }

    const encrypted = (flags & 1) !== 0;
    if (encrypted) encryptedCount++;
    const slash = path.lastIndexOf('/');
    items.push({
      path,
      name: path.slice(slash + 1),
      folder: path.slice(0, slash + 1),
      size,
      compressedSize,
      method,
      encrypted,
      offset,
    });
  }

  items.sort((a, b) =>
    a.folder === b.folder ? a.name.localeCompare(b.name) : a.folder.localeCompare(b.folder),
  );
  return { items, totalSize, encryptedCount, unsafeCount };
}

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Streams one entry's uncompressed bytes into `write`, a chunk at a time.
 * Stops if the data inflates past the size the archive declared (zip bomb).
 */
export async function extractItem(
  src: ByteSource,
  item: ZipItem,
  write: (chunk: Uint8Array) => Promise<void>,
  onProgress?: (bytesOut: number) => void,
): Promise<void> {
  if (item.encrypted) {
    throw new ZipError('This file is password-protected. Encrypted zips aren’t supported yet.');
  }
  if (item.method !== 0 && item.method !== 8) {
    throw new ZipError(`“${item.name}” uses a compression method this app can’t unpack.`);
  }

  const header = await src.read(item.offset, 30);
  const h = view(header);
  if (header.length < 30 || h.u32(0) !== SIG_LOCAL) throw new ZipError(NOT_A_ZIP);
  const dataStart = item.offset + 30 + h.u16(26) + h.u16(28);
  if (dataStart + item.compressedSize > src.size) throw new ZipError(NOT_A_ZIP);

  const damaged = () => new ZipError(`“${item.name}” is damaged and can’t be unpacked.`);
  let out = 0;
  let pending: Uint8Array[] = [];
  const accept = (chunk: Uint8Array) => {
    out += chunk.length;
    // Checked as data is produced, so a lying header can't balloon memory.
    if (out > item.size) {
      throw new ZipError(`“${item.name}” is larger than the zip claims. Stopped unpacking.`);
    }
    if (chunk.length) pending.push(chunk);
  };
  const inflater = item.method === 8 ? new Inflate((chunk) => accept(chunk)) : null;
  // Small input slices keep a single inflate step bounded (deflate expands ~1000x at most).
  const step = inflater ? INFLATE_STEP : CHUNK;

  let read = 0;
  let sinceYield = 0;
  do {
    const len = Math.min(step, item.compressedSize - read);
    const chunk = len > 0 ? await src.read(dataStart + read, len) : new Uint8Array(0);
    if (chunk.length < len) throw damaged();
    read += len;
    if (inflater) {
      try {
        inflater.push(chunk, read >= item.compressedSize);
      } catch (e) {
        throw e instanceof ZipError ? e : damaged();
      }
    } else {
      accept(chunk);
    }

    const ready = pending;
    pending = [];
    for (const c of ready) await write(c);
    sinceYield += len;
    if (sinceYield >= CHUNK) {
      sinceYield = 0;
      onProgress?.(out);
      await yieldToUi();
    }
  } while (read < item.compressedSize);

  if (out !== item.size) throw damaged();
  onProgress?.(out);
}
