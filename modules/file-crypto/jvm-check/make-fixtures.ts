/**
 * Writes fixtures.txt: files encrypted by the JS implementation (the reference), which
 * EvryCryptoCheck.java must open and reproduce byte-for-byte. Run via ./run.sh.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { toBase64 } from '../../../src/features/file-encrypt/lib/bytes';
import {
  cipherInfo,
  CIPHERS,
  type ScryptParams,
} from '../../../src/features/file-encrypt/lib/format';
import { deriveFileKey, type Secret } from '../../../src/features/file-encrypt/lib/keys';
import { encryptBytes } from '../../../src/features/file-encrypt/lib/stream';
import { parseHeader } from '../../../src/features/file-encrypt/lib/format';

let seed = 1;
const random = (n: number) =>
  Uint8Array.from({ length: n }, () => (seed = (seed * 1103515245 + 12345) >>> 0) >>> 24);

const lines: string[] = [];
const sizes = [0, 1, 4096, 4096 * 3, 4096 * 3 + 17];
const password = 'correct horse ⚡ battery';
const pwBytes = new TextEncoder().encode(password);
const small: ScryptParams = { logN: 10, r: 8, p: 1 };

for (const c of CIPHERS) {
  for (const size of sizes) {
    for (const kind of ['password', 'keyfile'] as const) {
      const secret: Secret = kind === 'password' ? { kind, password } : { kind, key: random(32) };
      const plain = random(size);
      const sealed = await encryptBytes(plain, {
        cipher: c.id,
        secret,
        name: `file-${size}.bin`,
        random,
        chunkSize: 4096,
        scrypt: small,
      });
      const { header, raw } = parseHeader(sealed);
      const key = await deriveFileKey(secret, header);
      lines.push(
        [
          cipherInfo(c.id).code,
          header.chunkSize,
          toBase64(raw),
          toBase64(key),
          toBase64(header.noncePrefix),
          toBase64(plain),
          toBase64(sealed),
          kind === 'password' ? toBase64(pwBytes) : '-',
          toBase64(header.salt),
          header.kdf.logN,
          header.kdf.r,
          header.kdf.p,
        ].join(' '),
      );
    }
  }
}

// One derivation with the app's real settings (N=2^17, r=8, p=1).
const salt = random(16);
const { scryptAsync } = await import('@noble/hashes/scrypt.js');
const realKey = await scryptAsync(pwBytes, salt, { N: 2 ** 17, r: 8, p: 1, dkLen: 32 });
writeFileSync(join(process.argv[2], 'fixtures.txt'), lines.join('\n') + '\n');
writeFileSync(
  join(process.argv[2], 'scrypt17.txt'),
  `${toBase64(pwBytes)} ${toBase64(salt)} ${toBase64(realKey)}\n`,
);
console.log(`wrote ${lines.length} fixtures`);
