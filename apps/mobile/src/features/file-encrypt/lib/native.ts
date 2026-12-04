/**
 * Bridge to the native FileCrypto module (Android). When present, scrypt and the file
 * chunk loop run natively (much faster than JS on Hermes, which has no JIT); headers,
 * HKDF and text mode stay in JS. On iOS / older builds everything falls back to JS.
 */
import FileCrypto from '../../../../modules/file-crypto';

import { fromBase64, toBase64 } from './bytes';
import { CancelledError, DAMAGED, EncryptError, WRONG_SECRET } from './errors';
import { cipherInfo, type CipherId } from './format';
import type { ScryptFn } from './keys';
import { randomBytes } from './random';

const supported = new Set<number>(FileCrypto?.supportedCiphers() ?? []);

/** True when files with this cipher can be processed natively on this device. */
export function nativeSupports(cipher: CipherId): boolean {
  return supported.has(cipherInfo(cipher).code);
}

const newJobId = () => toBase64(randomBytes(9));

/** Maps native rejection codes to the same user-facing errors the JS path throws. */
function mapError(e: unknown): Error {
  const code = (e as { code?: string } | null)?.code;
  switch (code) {
    case 'ERR_CANCELLED':
      return new CancelledError();
    case 'ERR_WRONG_SECRET':
      return new EncryptError(WRONG_SECRET);
    case 'ERR_DAMAGED':
      return new EncryptError(DAMAGED);
    case 'ERR_NO_MEMORY':
      return new EncryptError('Not enough free memory for this. Close other apps and try again.');
    case 'ERR_TOO_LARGE':
      return new EncryptError('File is too large.');
    default:
      return e instanceof Error ? e : new Error(String(e));
  }
}

/**
 * Runs a native job with progress events and cancellation. `isCancelled` is polled
 * because the screen flips a flag rather than calling us.
 */
async function runJob<T>(
  start: (jobId: string) => Promise<T>,
  onProgress?: (fraction: number) => void,
  isCancelled?: () => boolean,
): Promise<T> {
  const module = FileCrypto;
  if (!module) throw new EncryptError('Native encryption is not available.');
  const jobId = newJobId();
  const sub = module.addListener('onProgress', (e) => {
    if (e.jobId === jobId) onProgress?.(e.progress);
  });
  const poll = isCancelled
    ? setInterval(() => {
        if (isCancelled()) module.cancel(jobId);
      }, 100)
    : null;
  try {
    return await start(jobId);
  } catch (e) {
    throw mapError(e);
  } finally {
    if (poll) clearInterval(poll);
    sub.remove();
  }
}

/** Native scrypt, or null when the module isn't in this build. */
export const nativeScrypt: ScryptFn | undefined = FileCrypto
  ? async (password, salt, { N, r, p, dkLen, onProgress, isCancelled }) => {
      const logN = Math.log2(N);
      if (!Number.isInteger(logN)) throw new EncryptError('Unsupported password settings.');
      const key = await runJob(
        (jobId) =>
          FileCrypto!.scryptAsync(toBase64(password), toBase64(salt), logN, r, p, dkLen, jobId),
        onProgress,
        isCancelled,
      );
      return fromBase64(key);
    }
  : undefined;

export type NativeStream = {
  sourceUri: string;
  destUri: string;
  header: Uint8Array;
  cipher: CipherId;
  key: Uint8Array;
  noncePrefix: Uint8Array;
  chunkSize: number;
  totalBytes: number;
};

/** Seals (encrypt) or opens (decrypt) a whole file natively. */
export function streamFileNative(
  mode: 'seal' | 'open',
  s: NativeStream,
  onProgress?: (fraction: number) => void,
  isCancelled?: () => boolean,
): Promise<null> {
  return runJob(
    (jobId) => {
      const job = {
        sourceUri: s.sourceUri,
        destUri: s.destUri,
        headerB64: toBase64(s.header),
        cipher: cipherInfo(s.cipher).code,
        keyB64: toBase64(s.key),
        prefixB64: toBase64(s.noncePrefix),
        chunkSize: s.chunkSize,
        totalBytes: s.totalBytes,
        jobId,
      };
      return mode === 'seal' ? FileCrypto!.sealFileAsync(job) : FileCrypto!.openFileAsync(job);
    },
    onProgress,
    isCancelled,
  );
}
