/**
 * Self-checks for the pure crypto lib (the repo has no test runner).
 * Run: bun run --cwd packages/crypto test
 * Exits non-zero on the first failure.
 */
import nodeCrypto from 'node:crypto';

import { fromBase64, toBase64 } from '@everything/shared';
import { DAMAGED, WRONG_SECRET } from '../src/errors';
import { CIPHERS, hasMagic, parseHeader, safeFileName, type ScryptParams } from '../src/format';
import { buildKeyFile, parseKeyFile, type Secret } from '../src/keys';
import { decryptBytes, encryptBytes } from '../src/stream';
import { decryptText, encryptText } from '../src/text';

const random = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
/** Cheap scrypt settings so the checks run fast; the app uses N=2^17. */
const FAST: ScryptParams = { logN: 10, r: 8, p: 1 };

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

async function rejects(fn: () => Promise<unknown>, message?: string) {
  try {
    await fn();
  } catch (e) {
    if (message) {
      assert(e instanceof Error && e.message === message, `wrong error: ${String(e)}`);
    }
    return;
  }
  throw new Error('expected an error, got success');
}

const password: Secret = { kind: 'password', password: 'correct horse battery staple' };
const keySecret: Secret = { kind: 'keyfile', key: random(32) };
const SMALL_CHUNK = 64;

async function main() {
  for (const c of CIPHERS) {
    for (const secret of [password, keySecret]) {
      const label = `${c.label} / ${secret.kind}`;
      const enc = (plain: Uint8Array, chunkSize = SMALL_CHUNK) =>
        encryptBytes(plain, {
          cipher: c.id,
          secret,
          name: 'photo.jpg',
          random,
          chunkSize,
          scrypt: FAST,
        });

      await check(`${label}: round-trip, multi-chunk`, async () => {
        const plain = random(SMALL_CHUNK * 5 + 17);
        const sealed = await enc(plain);
        assert(hasMagic(sealed), 'magic missing');
        const { plain: out, header } = await decryptBytes(sealed, secret);
        sameBytes(out, plain);
        assert(header.name === 'photo.jpg', 'name not restored');
        assert(header.cipher === c.id, 'cipher not stored');
      });

      await check(`${label}: exact multiple of chunk size`, async () => {
        const plain = random(SMALL_CHUNK * 3);
        sameBytes((await decryptBytes(await enc(plain), secret)).plain, plain);
      });

      await check(`${label}: empty input`, async () => {
        const sealed = await enc(new Uint8Array(0));
        const { plain } = await decryptBytes(sealed, secret);
        assert(plain.length === 0, 'expected empty output');
      });

      await check(`${label}: default 1 MiB chunks`, async () => {
        const plain = random(1024 * 1024 + 3);
        sameBytes((await decryptBytes(await enc(plain, undefined), secret)).plain, plain);
      });

      await check(`${label}: wrong secret fails cleanly`, async () => {
        const sealed = await enc(random(200));
        const wrong: Secret =
          secret.kind === 'password'
            ? { kind: 'password', password: 'nope' }
            : { kind: 'keyfile', key: random(32) };
        await rejects(() => decryptBytes(sealed, wrong), WRONG_SECRET);
      });

      await check(`${label}: tampered byte fails`, async () => {
        const sealed = await enc(random(SMALL_CHUNK * 3));
        for (const at of [sealed.length - 1, sealed.length - SMALL_CHUNK - 30]) {
          const bad = sealed.slice();
          bad[at] ^= 1;
          await rejects(() => decryptBytes(bad, secret), DAMAGED);
        }
        // A change in the header (here: the stored name) breaks the AAD of every chunk.
        const { raw } = parseHeader(sealed);
        const bad = sealed.slice();
        bad[raw.length - 1] ^= 1;
        await rejects(() => decryptBytes(bad, secret));
      });

      await check(`${label}: truncated stream fails`, async () => {
        const sealed = await enc(random(SMALL_CHUNK * 4));
        const full = SMALL_CHUNK + 16;
        // Cut at a chunk boundary (drops the final chunk) and mid-chunk.
        await rejects(() => decryptBytes(sealed.subarray(0, sealed.length - full), secret));
        await rejects(() => decryptBytes(sealed.subarray(0, sealed.length - 5), secret));
        // Header only, no chunks at all.
        const { raw } = parseHeader(sealed);
        await rejects(() => decryptBytes(sealed.subarray(0, raw.length), secret));
      });

      await check(`${label}: reordered chunks fail`, async () => {
        const sealed = await enc(random(SMALL_CHUNK * 3));
        const { raw } = parseHeader(sealed);
        const full = SMALL_CHUNK + 16;
        const bad = sealed.slice();
        bad.set(sealed.subarray(raw.length + full, raw.length + 2 * full), raw.length);
        bad.set(sealed.subarray(raw.length, raw.length + full), raw.length + full);
        await rejects(() => decryptBytes(bad, secret));
      });

      await check(`${label}: appended data fails`, async () => {
        const sealed = await enc(random(SMALL_CHUNK * 2));
        const longer = new Uint8Array(sealed.length + SMALL_CHUNK + 16);
        longer.set(sealed);
        await rejects(() => decryptBytes(longer, secret));
      });
    }
  }

  await check('password file refuses a key file and vice versa', async () => {
    const opts = { cipher: 'aes-256-gcm' as const, name: 'a', random, scrypt: FAST };
    const byPw = await encryptBytes(random(10), { ...opts, secret: password });
    await rejects(() => decryptBytes(byPw, keySecret));
    const byKey = await encryptBytes(random(10), { ...opts, secret: keySecret });
    await rejects(() => decryptBytes(byKey, password));
  });

  await check('same input encrypts differently each time', async () => {
    const opts = { cipher: 'aes-256-gcm' as const, secret: keySecret, name: 'a', random };
    const plain = random(32);
    const a = await encryptBytes(plain, opts);
    const b = await encryptBytes(plain, opts);
    assert(toBase64(a) !== toBase64(b), 'ciphertexts should differ');
  });

  await check('text round-trip (unicode)', async () => {
    const text = 'Hello, wörld! 你好 👋\nline two';
    for (const secret of [password, keySecret]) {
      const armored = await encryptText(text, {
        cipher: 'xchacha20-poly1305',
        secret,
        random,
        scrypt: FAST,
      });
      assert(armored.startsWith('EVRYENC1:'), 'armor prefix missing');
      assert((await decryptText(`  ${armored}\n`, secret)) === text, 'text mismatch');
    }
  });

  await check('text: empty string, and garbage input', async () => {
    const armored = await encryptText('', {
      cipher: 'chacha20-poly1305',
      secret: keySecret,
      random,
    });
    assert((await decryptText(armored, keySecret)) === '', 'expected empty text');
    await rejects(() => decryptText('hello', keySecret));
    await rejects(() => decryptText('EVRYENC1:!!!', keySecret));
    await rejects(() => decryptText('EVRYENC1:AAAA', keySecret));
  });

  await check('key file build/parse and validation', () => {
    const key = random(32);
    const parsed = parseKeyFile(buildKeyFile(key, 'chacha20-poly1305'));
    sameBytes(parsed.key, key);
    assert(parsed.alg === 'chacha20-poly1305', 'alg lost');
    const bad = [
      'not json',
      '[]',
      JSON.stringify({ type: 'other', v: 1, key: toBase64(key) }),
      JSON.stringify({ type: 'everything-key', v: 2, key: toBase64(key) }),
      JSON.stringify({ type: 'everything-key', v: 1, key: toBase64(random(16)) }),
      JSON.stringify({ type: 'everything-key', v: 1, key: '%%%' }),
      JSON.stringify({ type: 'everything-key', v: 1 }),
    ];
    for (const text of bad) {
      let threw = false;
      try {
        parseKeyFile(text);
      } catch {
        threw = true;
      }
      assert(threw, `accepted a bad key file: ${text}`);
    }
  });

  await check('base64 round-trip', () => {
    for (const n of [0, 1, 2, 3, 4, 100, 9000]) {
      const b = random(n);
      sameBytes(fromBase64(toBase64(b)), b);
    }
  });

  await check('header names are made safe', () => {
    assert(safeFileName('../../etc/passwd') === '.._.._etc_passwd', 'slashes kept');
    assert(safeFileName('..') === 'decrypted', 'dot-dot kept');
    assert(safeFileName('') === 'decrypted', 'empty kept');
    assert(safeFileName('report.pdf') === 'report.pdf', 'normal name changed');
  });

  await check('rejects a non-encrypted buffer', async () => {
    await rejects(() => decryptBytes(random(100), keySecret));
  });

  await check('password mode with the real default scrypt (N=2^17)', async () => {
    const plain = random(100);
    const sealed = await encryptBytes(plain, {
      cipher: 'aes-256-gcm',
      secret: password,
      name: 'x',
      random,
    });
    const { header } = parseHeader(sealed);
    assert(header.kdf.logN === 17 && header.kdf.r === 8 && header.kdf.p === 1, 'kdf params');
    sameBytes((await decryptBytes(sealed, password)).plain, plain);
  });

  // Decrypt with Node's own crypto, following FORMAT.md only, to prove the spec is enough.
  await check('FORMAT.md interop: node:crypto decrypts our output', async () => {
    const plain = random(SMALL_CHUNK * 2 + 5);
    // Bun's node:crypto has no chacha20-poly1305; Node does.
    const available = nodeCrypto.getCiphers();
    const ciphers = (['aes-256-gcm', 'chacha20-poly1305'] as const).filter((c) =>
      available.includes(c),
    );
    assert(ciphers.includes('aes-256-gcm'), 'node:crypto lacks aes-256-gcm');
    for (const cipher of ciphers) {
      for (const secret of [password, keySecret]) {
        const sealed = await encryptBytes(plain, {
          cipher,
          secret,
          name: 'n',
          random,
          chunkSize: SMALL_CHUNK,
          scrypt: FAST,
        });
        sameBytes(externalDecrypt(sealed, secret), plain);
      }
    }
  });

  console.log(`\n${passed} checks passed`);
}

/** Independent reader written from FORMAT.md with node:crypto (AES-GCM / ChaCha20 only). */
function externalDecrypt(file: Uint8Array, secret: Secret): Uint8Array {
  const buf = Buffer.from(file);
  assert(buf.subarray(0, 8).toString('latin1') === 'EVRYENC\0', 'magic');
  const algo = ({ 1: 'aes-256-gcm', 2: 'chacha20-poly1305' } as const)[buf[9] as 1 | 2];
  const [logN, r, p] = [buf[11], buf[12], buf[13]];
  const salt = buf.subarray(14, 30);
  const chunkSize = buf.readUInt32LE(30);
  const prefix = buf.subarray(34, 41);
  const nameLen = buf.readUInt16LE(41);
  const headerEnd = 43 + nameLen;
  const aad = buf.subarray(0, headerEnd);
  const key =
    buf[10] === 0
      ? nodeCrypto.scryptSync((secret as { password: string }).password, salt, 32, {
          N: 2 ** logN,
          r,
          p,
          maxmem: 256 * 1024 * 1024,
        })
      : Buffer.from(
          nodeCrypto.hkdfSync(
            'sha256',
            (secret as { key: Uint8Array }).key,
            salt,
            Buffer.concat([Buffer.from('EVRYENC1 file key'), Buffer.from([buf[9]])]),
            32,
          ),
        );
  const out: Buffer[] = [];
  const full = chunkSize + 16;
  for (let at = headerEnd, i = 0; at < buf.length; at += full, i++) {
    const chunk = buf.subarray(at, Math.min(at + full, buf.length));
    const last = at + full >= buf.length;
    const nonce = Buffer.alloc(12);
    prefix.copy(nonce, 0);
    nonce.writeUInt32BE(i, 7);
    nonce[11] = last ? 1 : 0;
    const d = nodeCrypto.createDecipheriv(algo, key, nonce, { authTagLength: 16 } as never);
    (d as unknown as { setAAD(b: Buffer): void }).setAAD(aad);
    (d as unknown as { setAuthTag(b: Buffer): void }).setAuthTag(chunk.subarray(chunk.length - 16));
    out.push(d.update(chunk.subarray(0, chunk.length - 16)), d.final());
  }
  return new Uint8Array(Buffer.concat(out));
}

void main();
