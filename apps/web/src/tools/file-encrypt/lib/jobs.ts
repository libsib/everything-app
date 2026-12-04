/**
 * The four Encrypt / decrypt jobs, as plain async functions. The worker (../worker.ts)
 * only wires these to messages, so tests call them directly in bun.
 */
import {
  decryptText,
  encryptText,
  safeFileName,
  type CipherId,
  type ScryptParams,
  type Secret,
} from '@everything/crypto';

import { randomBytes } from './random';
import { blobSource, decryptSource, encryptSource, type StreamProgress } from './stream';

export type EncryptJob =
  | { kind: 'encrypt-file'; file: Blob; name: string; cipher: CipherId; secret: Secret }
  | { kind: 'decrypt-file'; file: Blob; secret: Secret }
  | { kind: 'encrypt-text'; text: string; cipher: CipherId; secret: Secret }
  | { kind: 'decrypt-text'; text: string; secret: Secret };

export type EncryptJobResult =
  { kind: 'file'; blob: Blob; name: string } | { kind: 'text'; text: string };

/** Only for tests: cheaper scrypt and smaller chunks. The UI always uses the defaults. */
export type JobOverrides = { scrypt?: ScryptParams; chunkSize?: number };

/** Name of the encrypted file: the original name plus `.enc`. */
export function encryptedName(name: string): string {
  return `${safeFileName(name, 'file')}.enc`;
}

/**
 * Collects output as many small Blobs instead of one growing array: the JS heap only
 * ever holds one chunk, and the browser may page the parts out to disk.
 */
function blobCollector() {
  const parts: Blob[] = [];
  return {
    sink: (part: Uint8Array) => parts.push(new Blob([part as Uint8Array<ArrayBuffer>])),
    blob: (type: string) => new Blob(parts, { type }),
  };
}

export async function runEncryptJob(
  job: EncryptJob,
  onProgress: (p: StreamProgress) => void = () => {},
  overrides: JobOverrides = {},
): Promise<EncryptJobResult> {
  const onKdfProgress = (fraction: number) => onProgress({ phase: 'kdf', fraction });
  switch (job.kind) {
    case 'encrypt-file': {
      const out = blobCollector();
      const name = safeFileName(job.name, 'file');
      await encryptSource(
        blobSource(job.file),
        { cipher: job.cipher, secret: job.secret, name, random: randomBytes, ...overrides },
        out.sink,
        { onProgress },
      );
      return {
        kind: 'file',
        blob: out.blob('application/octet-stream'),
        name: encryptedName(name),
      };
    }
    case 'decrypt-file': {
      const out = blobCollector();
      const header = await decryptSource(blobSource(job.file), job.secret, out.sink, {
        onProgress,
      });
      return { kind: 'file', blob: out.blob(''), name: safeFileName(header.name) };
    }
    case 'encrypt-text': {
      const text = await encryptText(job.text, {
        cipher: job.cipher,
        secret: job.secret,
        random: randomBytes,
        onKdfProgress,
        scrypt: overrides.scrypt,
      });
      return { kind: 'text', text };
    }
    case 'decrypt-text':
      return { kind: 'text', text: await decryptText(job.text, job.secret, onKdfProgress) };
  }
}
