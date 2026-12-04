/**
 * Self-checks for @everything/calc/text. Run: bun run --cwd packages/calc test
 * Exits non-zero on the first failure.
 */
import {
  applyTransform,
  base64Decode,
  base64Encode,
  convertCase,
  countWords,
  createDigest,
  digestHex,
  formatSpan,
  generatePassphrase,
  generatePassword,
  graphemes,
  HASH_ALGORITHMS,
  makeRandomInt,
  MAX_LENGTH,
  MIN_LENGTH,
  MIN_WORDS,
  passwordEntropy,
  sameDigest,
  type PasswordOptions,
  type RandomFill,
  strength,
  textStats,
  toHex,
  WORDS,
} from '../src/text';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL ${name}`);
    process.exit(1);
  }
  passed++;
}

/** Deterministic xorshift fill so the checks are repeatable (the app injects a CSPRNG). */
function seededFill(seed: number): RandomFill {
  let x = seed >>> 0 || 1;
  return (array) => {
    for (let i = 0; i < array.length; i++) {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      array[i] = x >>> 0;
    }
    return array;
  };
}

// Case conversion
check('upper', convertCase('hello world', 'upper') === 'HELLO WORLD');
check(
  'title keeps minor words',
  convertCase('the lord of the rings', 'title') === 'The Lord of the Rings',
);
check('camel', convertCase('hello big world', 'camel') === 'helloBigWorld');
check('snake', convertCase('Hello Big World', 'snake') === 'hello_big_world');
check('kebab', convertCase('Hello Big World', 'kebab') === 'hello-big-world');

// Graphemes and counts
check('graphemes keep emoji + combining marks', graphemes('é👍🏽a').length === 3);
check('countWords', countWords('Hello, world!  How are you?') === 5);
check('countWords CJK counts characters', countWords('你好') === 2);
const stats = textStats('One. Two!\n\nThree?');
check('textStats sentences', stats.sentences === 3);
check('textStats paragraphs', stats.paragraphs === 2);
check('textStats lines', stats.lines === 3);
check('textStats empty', textStats('').characters === 0 && textStats('').lines === 0);
check(
  'formatSpan',
  formatSpan(45) === '45 sec' &&
    formatSpan(200) === '3 min 20 sec' &&
    formatSpan(7500) === '2 hr 5 min',
);

// Transforms
for (const s of ['', 'a', 'ab', 'abc', 'héllo wörld', '😀 नमस्ते']) {
  check(`base64 round trip ${JSON.stringify(s)}`, base64Decode(base64Encode(s)) === s);
}
check('base64 known value', base64Encode('hello') === 'aGVsbG8=');
check('base64 url-safe decode', base64Decode('aGVsbG8') === 'hello');
const badB64 = applyTransform('a', 'base64-decode');
check('base64 invalid input is an error', !badB64.ok);
const url = applyTransform('a b&c', 'url-encode');
check('url-encode', url.ok && url.text === 'a%20b%26c');
const badUrl = applyTransform('%E0%A4%A', 'url-decode');
check('url-decode malformed', !badUrl.ok && badUrl.error.includes('Malformed'));
const sorted = applyTransform('b\na\nB\n10\n9', 'sort-lines');
check('sort-lines natural', sorted.ok && sorted.text === '9\n10\na\nb\nB');
const dedupe = applyTransform('x\ny\nx', 'dedupe-lines');
check('dedupe-lines', dedupe.ok && dedupe.text === 'x\ny');
const rev = applyTransform('ab👍🏽', 'reverse');
check('reverse by grapheme', rev.ok && rev.text === '👍🏽ba');

// Password / passphrase with injected randomness
const opts: PasswordOptions = {
  length: 20,
  upper: true,
  lower: true,
  digits: true,
  symbols: false,
  avoidAmbiguous: true,
};
const pw = generatePassword(opts, seededFill(42));
check('password length', pw.length === 20);
check('password has every class', /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw));
check('password avoids ambiguous', !/[Il1O0]/.test(pw));
check('password has no symbols', /^[A-Za-z0-9]+$/.test(pw));
check('password deterministic for same fill', generatePassword(opts, seededFill(42)) === pw);
check(
  'password length clamped',
  generatePassword({ ...opts, length: 1 }, seededFill(1)).length === MIN_LENGTH,
);
check(
  'password length clamped high',
  generatePassword({ ...opts, length: 999 }, seededFill(1)).length === MAX_LENGTH,
);
check(
  'password empty with no classes',
  generatePassword({ ...opts, upper: false, lower: false, digits: false }, seededFill(1)) === '',
);
const phrase = generatePassphrase({ words: 2, separator: '-', capitalize: true }, seededFill(7));
const parts = phrase.split('-');
check('passphrase clamps to MIN_WORDS', parts.length === MIN_WORDS);
check(
  'passphrase words are from the list, capitalized',
  parts.every((w) => WORDS.includes(w.toLowerCase()) && w[0] === w[0].toUpperCase()),
);
const rand = makeRandomInt(seededFill(3));
let inRange = true;
for (let i = 0; i < 1000; i++) {
  const v = rand(7);
  if (v < 0 || v >= 7 || !Number.isInteger(v)) inRange = false;
}
check('makeRandomInt stays in range', inRange);
check(
  'entropy and strength',
  strength(passwordEntropy(opts)) === 'Very strong' && strength(10) === 'Weak',
);

// Hashes (known-answer vectors for "abc" and the empty string)
const abc = new TextEncoder().encode('abc');
const ABC: Record<string, string> = {
  MD5: '900150983cd24fb0d6963f7d28e17f72',
  'SHA-1': 'a9993e364706816aba3e25717850c26c9cd0d89d',
  'SHA-256': 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  'SHA-512':
    'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
};
for (const algo of HASH_ALGORITHMS) {
  check(`digestHex ${algo}`, digestHex(algo, abc) === ABC[algo]);
  const d = createDigest(algo);
  d.update(abc.subarray(0, 1));
  d.update(new Uint8Array(0));
  d.update(abc.subarray(1));
  check(`createDigest ${algo} in chunks`, d.hex() === ABC[algo]);
}
check('MD5 of empty', digestHex('MD5', new Uint8Array(0)) === 'd41d8cd98f00b204e9800998ecf8427e');
check('toHex', toHex(new Uint8Array([0, 15, 255])) === '000fff');
check('sameDigest ignores case and spaces', sameDigest('AB cd\n', 'abcd'));
check('sameDigest mismatch', !sameDigest('abcd', 'abce'));

console.log(`text: ${passed} checks passed`);
