import { NativeModule, requireOptionalNativeModule } from 'expo';

export type FileCryptoProgressEvent = { jobId: string; progress: number };

export type StreamJob = {
  /** file:// or content:// */
  sourceUri: string;
  /** file:// uri, created or truncated. */
  destUri: string;
  /** Exact header bytes (base64): written first on seal; compared and used as AAD on open. */
  headerB64: string;
  /** 1 AES-256-GCM, 2 ChaCha20-Poly1305, 3 XChaCha20-Poly1305 */
  cipher: number;
  keyB64: string;
  prefixB64: string;
  chunkSize: number;
  /** Only used for progress. */
  totalBytes: number;
  jobId: string;
};

/**
 * Rejection codes: ERR_CANCELLED, ERR_WRONG_SECRET (first chunk failed to open),
 * ERR_DAMAGED (later chunk / header mismatch / cut short), ERR_NO_MEMORY, ERR_PARAMS,
 * ERR_TOO_LARGE, ERR_CRYPTO (anything else, e.g. IO).
 */
declare class FileCryptoNativeModule extends NativeModule<{
  onProgress: (event: FileCryptoProgressEvent) => void;
}> {
  /** Cipher codes this device runs natively: 1 AES-256-GCM, 2 ChaCha20-, 3 XChaCha20-Poly1305. */
  supportedCiphers(): number[];
  /** scrypt; password and salt as base64 bytes. Resolves to the base64 key. */
  scryptAsync(
    passwordB64: string,
    saltB64: string,
    logN: number,
    r: number,
    p: number,
    dkLen: number,
    jobId: string,
  ): Promise<string>;
  /** Writes header then sealed chunks of sourceUri to destUri (a file:// uri). */
  sealFileAsync(job: StreamJob): Promise<null>;
  /** Checks the header bytes, then opens each chunk of sourceUri into destUri. */
  openFileAsync(job: StreamJob): Promise<null>;
  cancel(jobId: string): void;
}

/** null on iOS / builds without the module. */
export default requireOptionalNativeModule<FileCryptoNativeModule>('FileCrypto');
