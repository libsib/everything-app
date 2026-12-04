/**
 * Interop checks for the web Encrypt / decrypt tool: the exact code the worker runs
 * (lib/jobs.ts → lib/stream.ts over Blob.slice) against @everything/crypto's in-memory
 * reference, which the mobile app's files are checked against too.
 * Run: bun run --cwd apps/web test
 */
import {
  CancelledError,
  CIPHERS,
  DAMAGED,
  decryptBytes,
  decryptText,
  encryptBytes,
  encryptText,
  hasMagic,
  parseHeader,
  WRONG_SECRET,
  type ScryptParams,
  type Secret,
} from '@everything/crypto';
import { concatBytes } from '@everything/shared';

import { runEncryptJob, type EncryptJobResult } from '../src/tools/file-encrypt/lib/jobs';
import {
  blobSource,
  bytesSource,
  decryptSource,
  encryptSource,
  peekSource,
} from '../src/tools/file-encrypt/lib/stream';

const random = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
/** A Blob over bytes, like the File the page hands to the worker. */
const blob = (bytes: Uint8Array) => new Blob([bytes as Uint8Array<ArrayBuffer>]);
/** Cheap scrypt so the checks run fast; the UI uses the package default (N=2^17). */
const FAST: ScryptParams = { logN: 10, r: 8, p: 1 };
const SMALL_CHUNK = 64;

let passed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n     ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(1);
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function sameBytes(a: Uint8Array, b: Uint8Array) {
  assert(a.length === b.length, `length ${a.length} != ${b.length}`);
  for (let i = 0; i < a.length; i++) assert(a[i] === b[i], `byte ${i} differs`);
}

async function rejects(
  fn: () => Promise<unknown>,
  message?: string,
  type?: new (...args: never[]) => Error,
) {
  try {
    await fn();
  } catch (e) {
    if (message) assert(e instanceof Error && e.message === message, `wrong error: ${String(e)}`);
    if (type) assert(e instanceof type, `wrong error type: ${String(e)}`);
    return;
  }
  throw new Error('expected an error, got success');
}

async function fileBytes(result: EncryptJobResult): Promise<{ bytes: Uint8Array; name: string }> {
  assert(result.kind === 'file', 'expected a file result');
  return { bytes: new Uint8Array(await result.blob.arrayBuffer()), name: result.name };
}

/** Deterministic "random" so two encryptions can be compared byte for byte. */
function seeded(seed: number) {
  let s = seed;
  return (n: number) => {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      s = (s * 1103515245 + 12345) >>> 0;
      out[i] = s >>> 24;
    }
    return out;
  };
}

const password: Secret = { kind: 'password', password: 'correct horse battery staple' };
const keySecret: Secret = { kind: 'keyfile', key: random(32) };

async function main() {
  for (const c of CIPHERS) {
    for (const secret of [password, keySecret]) {
      const label = `${c.label} / ${secret.kind}`;
      const overrides = { scrypt: FAST, chunkSize: SMALL_CHUNK };

      // Empty, under one chunk, exactly one, one plus a byte, several and a remainder.
      for (const size of [0, 1, SMALL_CHUNK, SMALL_CHUNK + 1, SMALL_CHUNK * 3 + 7]) {
        await check(`${label}: web encrypt (${size} B) → package decrypt`, async () => {
          const plain = random(size);
          const out = await fileBytes(
            await runEncryptJob(
              {
                kind: 'encrypt-file',
                file: blob(plain),
                name: 'photo.jpg',
                cipher: c.id,
                secret,
              },
              undefined,
              overrides,
            ),
          );
          assert(out.name === 'photo.jpg.enc', `name ${out.name}`);
          assert(hasMagic(out.bytes), 'magic');
          const { plain: back, header } = await decryptBytes(out.bytes, secret);
          sameBytes(back, plain);
          assert(header.name === 'photo.jpg', 'stored name');
          assert(header.cipher === c.id, 'cipher');
        });

        await check(`${label}: package encrypt (${size} B) → web decrypt`, async () => {
          const plain = random(size);
          const sealed = await encryptBytes(plain, {
            cipher: c.id,
            secret,
            name: 'notes.pdf',
            random,
            chunkSize: SMALL_CHUNK,
            scrypt: FAST,
          });
          const out = await fileBytes(
            await runEncryptJob({ kind: 'decrypt-file', file: blob(sealed), secret }),
          );
          sameBytes(out.bytes, plain);
          assert(out.name === 'notes.pdf', `restored name ${out.name}`);
        });
      }

      await check(`${label}: streaming output is byte-identical to encryptBytes`, async () => {
        const plain = random(SMALL_CHUNK * 4 + 9);
        const setup = {
          cipher: c.id,
          secret,
          name: 'same.bin',
          chunkSize: SMALL_CHUNK,
          scrypt: FAST,
        };
        const reference = await encryptBytes(plain, { ...setup, random: seeded(7) });
        const parts: Uint8Array[] = [];
        await encryptSource(blobSource(blob(plain)), { ...setup, random: seeded(7) }, (p) =>
          parts.push(p),
        );
        sameBytes(concatBytes(...parts), reference);
      });
    }
  }

  await check('default settings (1 MiB chunks, key file): web ↔ package, 2.5 MiB', async () => {
    const plain = random(2.5 * 1024 * 1024);
    const out = await fileBytes(
      await runEncryptJob({
        kind: 'encrypt-file',
        file: blob(plain),
        name: 'video.mp4',
        cipher: 'xchacha20-poly1305',
        secret: keySecret,
      }),
    );
    const { header } = parseHeader(out.bytes);
    assert(header.chunkSize === 1024 * 1024, 'default chunk size');
    sameBytes((await decryptBytes(out.bytes, keySecret)).plain, plain);
  });

  await check('default settings (scrypt N=2^17, password): web ↔ package', async () => {
    const plain = random(1000);
    const out = await fileBytes(
      await runEncryptJob({
        kind: 'encrypt-file',
        file: blob(plain),
        name: 'a.txt',
        cipher: 'aes-256-gcm',
        secret: password,
      }),
    );
    const { header } = parseHeader(out.bytes);
    assert(header.kdf.logN === 17 && header.kdf.r === 8 && header.kdf.p === 1, 'default scrypt');
    sameBytes((await decryptBytes(out.bytes, password)).plain, plain);
  });

  await check('text: web encrypt → package decrypt, and back', async () => {
    const text = 'Namaste 🙏 — ünïcödé';
    const web = await runEncryptJob(
      { kind: 'encrypt-text', text, cipher: 'chacha20-poly1305', secret: password },
      undefined,
      { scrypt: FAST },
    );
    assert(web.kind === 'text' && web.text.startsWith('EVRYENC1:'), 'armored');
    assert((await decryptText(web.text, password)) === text, 'package decrypts web text');
    const armored = await encryptText(text, {
      cipher: 'xchacha20-poly1305',
      secret: keySecret,
      random,
      scrypt: FAST,
    });
    const back = await runEncryptJob({ kind: 'decrypt-text', text: armored, secret: keySecret });
    assert(back.kind === 'text' && back.text === text, 'web decrypts package text');
  });

  const sealed = await encryptBytes(random(SMALL_CHUNK * 3), {
    cipher: 'aes-256-gcm',
    secret: password,
    name: 'x.bin',
    random,
    chunkSize: SMALL_CHUNK,
    scrypt: FAST,
  });

  await check('wrong password gives the package message', () =>
    rejects(
      () =>
        runEncryptJob({
          kind: 'decrypt-file',
          file: blob(sealed),
          secret: { kind: 'password', password: 'nope' },
        }),
      WRONG_SECRET,
    ),
  );

  await check('key file for a password file is refused', () =>
    rejects(
      () => runEncryptJob({ kind: 'decrypt-file', file: blob(sealed), secret: keySecret }),
      'This file was locked with a password, not a key file.',
    ),
  );

  await check('a changed byte in a later chunk is DAMAGED', async () => {
    const bad = sealed.slice();
    bad[bad.length - 3] ^= 1;
    await rejects(
      () => runEncryptJob({ kind: 'decrypt-file', file: blob(bad), secret: password }),
      DAMAGED,
    );
  });

  await check('a dropped final chunk fails', () =>
    rejects(() =>
      runEncryptJob({
        kind: 'decrypt-file',
        file: blob(sealed.subarray(0, sealed.length - 40)),
        secret: password,
      }),
    ),
  );

  await check('peek: plain, encrypted, broken', async () => {
    assert((await peekSource(bytesSource(random(10)))).kind === 'plain', 'plain');
    const enc = await peekSource(blobSource(blob(sealed)));
    assert(enc.kind === 'encrypted' && enc.parsed.header.name === 'x.bin', 'encrypted');
    assert((await peekSource(bytesSource(sealed.subarray(0, 12)))).kind === 'broken', 'broken');
  });

  await check('isCancelled stops the chunk loop', () =>
    rejects(
      () => decryptSource(bytesSource(sealed), password, () => {}, { isCancelled: () => true }),
      undefined,
      CancelledError,
    ),
  );

  await check('progress reaches 1 and is in order', async () => {
    const seen: number[] = [];
    await runEncryptJob({ kind: 'decrypt-file', file: blob(sealed), secret: password }, (p) => {
      if (p.phase === 'chunks') seen.push(p.fraction);
    });
    assert(seen.length === 3 && seen[2] === 1, `progress ${seen.join()}`);
    assert(
      seen.every((f, i) => i === 0 || f > seen[i - 1]),
      'increasing',
    );
  });

  console.log(`file-encrypt: ${passed} checks passed`);
}

void main();
