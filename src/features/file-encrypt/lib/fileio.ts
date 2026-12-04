/**
 * Streams files through the chunked cipher with expo-file-system FileHandles, one
 * chunk (1 MiB) at a time, so large files never sit in memory whole.
 */
import { File, FileMode, type FileHandle } from 'expo-file-system';

import { deleteFile, reserveOutputPath, writeOutput, type OutputFile } from '@/core/media';
import { utf8Decode, utf8Encode } from '@/core/utils/utf8';

import { wipe } from './bytes';
import { CancelledError, EncryptError } from './errors';
import {
  cipherChunkCount,
  hasMagic,
  MAX_HEADER_LENGTH,
  parseHeader,
  plainChunkCount,
  safeFileName,
  TAG_LENGTH,
  type CipherId,
  type ParsedHeader,
} from './format';
import {
  buildKeyFile,
  deriveFileKey,
  KEY_FILE_EXTENSION,
  MAX_KEY_FILE_BYTES,
  parseKeyFile,
  type KeyFile,
  type Secret,
} from './keys';
import { nativeScrypt, nativeSupports, streamFileNative } from './native';
import { randomBytes } from './random';
import { prepareEncrypt, startDecrypt, startEncrypt } from './stream';

export type Progress = { phase: 'kdf' | 'chunks'; fraction: number };

export type JobOptions = {
  onProgress?: (p: Progress) => void;
  /** Checked between chunks; returning true stops the job and deletes the partial output. */
  isCancelled?: () => boolean;
};

/** Lets React render (progress) between chunks. */
const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Reads exactly `length` bytes unless the file ends first. */
async function readUpTo(handle: FileHandle, length: number): Promise<Uint8Array> {
  const first = await handle.readBytes(length);
  if (first.length === length || first.length === 0) return first;
  const out = new Uint8Array(length);
  out.set(first);
  let filled = first.length;
  while (filled < length) {
    const more = await handle.readBytes(length - filled);
    if (more.length === 0) break;
    out.set(more, filled);
    filled += more.length;
  }
  return filled === length ? out : out.slice(0, filled);
}

export type Peek =
  | { kind: 'plain' }
  | { kind: 'encrypted'; parsed: ParsedHeader }
  | { kind: 'broken'; message: string };

/** Looks at the start of a file: is it ours, and if so what does it need to open? */
export async function peekFile(uri: string): Promise<Peek> {
  const file = new File(uri);
  const handle = file.open(FileMode.ReadOnly);
  try {
    const head = await readUpTo(handle, Math.min(file.size, MAX_HEADER_LENGTH));
    if (!hasMagic(head)) return { kind: 'plain' };
    try {
      return { kind: 'encrypted', parsed: parseHeader(head) };
    } catch (e) {
      return { kind: 'broken', message: e instanceof Error ? e.message : String(e) };
    }
  } finally {
    handle.close();
  }
}

/** Opens `uri` for reading and a fresh output file for writing; cleans up on failure. */
async function pipe<T>(
  sourceUri: string,
  outputName: string,
  body: (reader: FileHandle, writer: FileHandle, total: number) => Promise<T>,
): Promise<{ result: T; file: OutputFile }> {
  const source = new File(sourceUri);
  const reader = source.open(FileMode.ReadOnly);
  const out = new File(reserveOutputPath(outputName).uri);
  let writer: FileHandle | null = null;
  try {
    out.create();
    writer = out.open(FileMode.WriteOnly);
    const result = await body(reader, writer, source.size);
    writer.close();
    writer = null;
    // Name is the clean one, so "Save" in OutputCard keeps it; the uri stays unique.
    return { result, file: { uri: out.uri, name: outputName, size: new File(out.uri).size } };
  } catch (e) {
    // Never leave a partial (or partly decrypted) file behind.
    writer?.close();
    writer = null;
    deleteFile(out.uri);
    throw e;
  } finally {
    reader.close();
  }
}

/** Runs a native seal/open into a fresh output file; deletes it on any failure. */
async function nativePipe(
  outputName: string,
  run: (destUri: string) => Promise<unknown>,
): Promise<OutputFile> {
  const destUri = reserveOutputPath(outputName).uri;
  try {
    await run(destUri);
  } catch (e) {
    deleteFile(destUri);
    throw e;
  }
  return { uri: destUri, name: outputName, size: new File(destUri).size };
}

export async function encryptFile(
  source: { uri: string; name: string },
  cipher: CipherId,
  secret: Secret,
  { onProgress, isCancelled }: JobOptions = {},
): Promise<OutputFile> {
  const originalName = safeFileName(source.name, 'file');
  const kdfProgress = (fraction: number) => onProgress?.({ phase: 'kdf', fraction });
  const setup = {
    cipher,
    secret,
    name: originalName,
    random: randomBytes,
    onKdfProgress: kdfProgress,
    kdf: nativeScrypt,
    isCancelled,
  };

  if (nativeSupports(cipher)) {
    const { header, headerBytes, key } = await prepareEncrypt(setup);
    try {
      if (isCancelled?.()) throw new CancelledError();
      return await nativePipe(`${originalName}.enc`, (destUri) =>
        streamFileNative(
          'seal',
          {
            sourceUri: source.uri,
            destUri,
            header: headerBytes,
            cipher,
            key,
            noncePrefix: header.noncePrefix,
            chunkSize: header.chunkSize,
            totalBytes: new File(source.uri).size,
          },
          (fraction) => onProgress?.({ phase: 'chunks', fraction }),
          isCancelled,
        ),
      );
    } finally {
      wipe(key);
    }
  }

  const { header, headerBytes, sealer } = await startEncrypt(setup);
  if (isCancelled?.()) {
    sealer.finish();
    throw new CancelledError();
  }

  const { file } = await pipe(source.uri, `${originalName}.enc`, async (reader, writer, total) => {
    try {
      await writer.writeBytes(headerBytes);
      const size = header.chunkSize;
      const count = plainChunkCount(total, size);
      for (let i = 0; i < count; i++) {
        if (isCancelled?.()) throw new CancelledError();
        const want = Math.min(size, total - i * size);
        const plain = await readUpTo(reader, want);
        if (plain.length !== want) {
          throw new EncryptError('The file changed while it was being read. Try again.');
        }
        await writer.writeBytes(sealer.seal(plain, i === count - 1));
        onProgress?.({ phase: 'chunks', fraction: (i + 1) / count });
        await yieldToUi();
      }
    } finally {
      sealer.finish();
    }
  });
  return file;
}

export async function decryptFile(
  sourceUri: string,
  secret: Secret,
  { onProgress, isCancelled }: JobOptions = {},
): Promise<{ file: OutputFile; originalName: string }> {
  const peek = await peekFile(sourceUri);
  if (peek.kind === 'plain') throw new EncryptError('This isn’t a file encrypted by this app.');
  if (peek.kind === 'broken') throw new EncryptError(peek.message);
  const { header, raw } = peek.parsed;

  const bodyLength = new File(sourceUri).size - raw.length;
  // Fails fast on a cut-short file, before the slow password step.
  const count = cipherChunkCount(bodyLength, header.chunkSize);
  const kdfProgress = (fraction: number) => onProgress?.({ phase: 'kdf', fraction });
  const originalName = safeFileName(header.name);

  if (nativeSupports(header.cipher)) {
    const key = await deriveFileKey(secret, header, kdfProgress, nativeScrypt, isCancelled);
    try {
      if (isCancelled?.()) throw new CancelledError();
      const file = await nativePipe(originalName, (destUri) =>
        streamFileNative(
          'open',
          {
            sourceUri,
            destUri,
            header: raw,
            cipher: header.cipher,
            key,
            noncePrefix: header.noncePrefix,
            chunkSize: header.chunkSize,
            totalBytes: new File(sourceUri).size,
          },
          (fraction) => onProgress?.({ phase: 'chunks', fraction }),
          isCancelled,
        ),
      );
      return { file, originalName };
    } finally {
      wipe(key);
    }
  }

  const opener = await startDecrypt(header, raw, secret, kdfProgress, nativeScrypt, isCancelled);
  if (isCancelled?.()) {
    opener.finish();
    throw new CancelledError();
  }

  const { file } = await pipe(sourceUri, originalName, async (reader, writer) => {
    try {
      reader.offset = raw.length;
      const full = header.chunkSize + TAG_LENGTH;
      for (let i = 0; i < count; i++) {
        if (isCancelled?.()) throw new CancelledError();
        const want = Math.min(full, bodyLength - i * full);
        const sealed = await readUpTo(reader, want);
        if (sealed.length !== want) {
          throw new EncryptError('The file changed while it was being read. Try again.');
        }
        await writer.writeBytes(opener.open(sealed, i === count - 1));
        onProgress?.({ phase: 'chunks', fraction: (i + 1) / count });
        await yieldToUi();
      }
    } finally {
      opener.finish();
    }
  });
  return { file, originalName };
}

/** Writes a key file to the output folder so the user can share or save it. */
export async function writeKeyFile(
  baseName: string,
  key: Uint8Array,
  alg: CipherId,
): Promise<OutputFile> {
  const name = `${safeFileName(baseName, 'key')}${KEY_FILE_EXTENSION}`;
  const out = await writeOutput(name, utf8Encode(buildKeyFile(key, alg)));
  return { ...out, name };
}

/** Reads and validates a key file picked by the user. */
export async function readKeyFile(uri: string): Promise<KeyFile> {
  const file = new File(uri);
  if (file.size > MAX_KEY_FILE_BYTES)
    throw new EncryptError('This isn’t a key file from this app.');
  let text: string;
  try {
    text = utf8Decode(await file.bytes());
  } catch {
    throw new EncryptError('This isn’t a key file from this app.');
  }
  return parseKeyFile(text);
}
