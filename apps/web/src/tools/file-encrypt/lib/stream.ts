/**
 * Streams a file through EVRYENC v1 one chunk at a time, over a "read slice" callback.
 * No DOM here (Blob is used, which bun also has), so test/file-encrypt.check.ts runs
 * exactly this code. The worker drives it; see ./jobs.ts.
 *
 * Memory: only one chunk (1 MiB by default) is in flight. Output goes to a sink; the
 * worker turns each sealed/opened chunk into a small Blob, which browsers may keep on
 * disk instead of in the JS heap.
 */
import {
  CancelledError,
  cipherChunkCount,
  EncryptError,
  hasMagic,
  MAX_HEADER_LENGTH,
  parseHeader,
  plainChunkCount,
  startDecrypt,
  startEncrypt,
  TAG_LENGTH,
  type EncryptSetup,
  type Header,
  type ParsedHeader,
  type Secret,
} from '@everything/crypto';

/** Random access to the input: `read(start, end)` returns bytes [start, end). */
export type ByteSource = {
  size: number;
  read: (start: number, end: number) => Promise<Uint8Array>;
};

/** Receives output parts in order. */
export type ByteSink = (part: Uint8Array) => void;

export type StreamProgress = { phase: 'kdf' | 'chunks'; fraction: number };

export type StreamOptions = {
  onProgress?: (p: StreamProgress) => void;
  /** Checked between chunks; returning true throws CancelledError. */
  isCancelled?: () => boolean;
};

export const READ_FAILED =
  'The file couldn’t be read. It may have been changed, moved or deleted. Choose it again.';
const CHANGED = 'The file changed while it was being read. Try again.';

/** A ByteSource over a Blob/File, reading with `Blob.slice` (never the whole file). */
export function blobSource(blob: Blob): ByteSource {
  return {
    size: blob.size,
    read: async (start, end) => {
      try {
        return new Uint8Array(await blob.slice(start, end).arrayBuffer());
      } catch {
        throw new EncryptError(READ_FAILED);
      }
    },
  };
}

/** A ByteSource over bytes already in memory (tests, text). */
export function bytesSource(bytes: Uint8Array): ByteSource {
  return { size: bytes.length, read: async (start, end) => bytes.subarray(start, end) };
}

export type Peek =
  | { kind: 'plain' }
  | { kind: 'encrypted'; parsed: ParsedHeader }
  | { kind: 'broken'; message: string };

/** Looks at the start of the input: is it ours, and if so what does it need to open? */
export async function peekSource(src: ByteSource): Promise<Peek> {
  const head = await src.read(0, Math.min(src.size, MAX_HEADER_LENGTH));
  if (!hasMagic(head)) return { kind: 'plain' };
  try {
    return { kind: 'encrypted', parsed: parseHeader(head) };
  } catch (e) {
    return { kind: 'broken', message: e instanceof Error ? e.message : String(e) };
  }
}

async function readExactly(src: ByteSource, start: number, length: number): Promise<Uint8Array> {
  const bytes = await src.read(start, start + length);
  if (bytes.length !== length) throw new EncryptError(CHANGED);
  return bytes;
}

export type EncryptStreamSetup = Omit<EncryptSetup, 'onKdfProgress' | 'isCancelled'>;

/**
 * Encrypts `src` into `sink`: header, then one sealed chunk per `chunkSize` bytes.
 * Byte-identical to `encryptBytes` for the same random bytes.
 */
export async function encryptSource(
  src: ByteSource,
  setup: EncryptStreamSetup,
  sink: ByteSink,
  { onProgress, isCancelled }: StreamOptions = {},
): Promise<Header> {
  const { header, headerBytes, sealer } = await startEncrypt({
    ...setup,
    onKdfProgress: (fraction) => onProgress?.({ phase: 'kdf', fraction }),
  });
  try {
    sink(headerBytes);
    const size = header.chunkSize;
    const count = plainChunkCount(src.size, size);
    for (let i = 0; i < count; i++) {
      if (isCancelled?.()) throw new CancelledError();
      const start = i * size;
      const plain = await readExactly(src, start, Math.min(size, src.size - start));
      sink(sealer.seal(plain, i === count - 1));
      onProgress?.({ phase: 'chunks', fraction: (i + 1) / count });
    }
  } finally {
    // Wipes the key (a no-op if the last seal already did).
    sealer.finish();
  }
  return header;
}

/**
 * Decrypts `src` into `sink`. Throws the package's clean EncryptError on a wrong
 * secret or damaged data; the caller must then discard whatever reached the sink.
 */
export async function decryptSource(
  src: ByteSource,
  secret: Secret,
  sink: ByteSink,
  { onProgress, isCancelled }: StreamOptions = {},
): Promise<Header> {
  const peek = await peekSource(src);
  if (peek.kind === 'plain') throw new EncryptError('This isn’t a file encrypted by this app.');
  if (peek.kind === 'broken') throw new EncryptError(peek.message);
  const { header, raw } = peek.parsed;

  const bodyLength = src.size - raw.length;
  // Fails fast on a cut-short file, before the slow password step.
  const count = cipherChunkCount(bodyLength, header.chunkSize);
  const opener = await startDecrypt(header, raw, secret, (fraction) =>
    onProgress?.({ phase: 'kdf', fraction }),
  );
  try {
    const full = header.chunkSize + TAG_LENGTH;
    for (let i = 0; i < count; i++) {
      if (isCancelled?.()) throw new CancelledError();
      const start = raw.length + i * full;
      const sealed = await readExactly(src, start, Math.min(full, src.size - start));
      sink(opener.open(sealed, i === count - 1));
      onProgress?.({ phase: 'chunks', fraction: (i + 1) / count });
    }
  } finally {
    opener.finish();
  }
  return header;
}
