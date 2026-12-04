# EVRYENC v1 file format

Files made by the Encrypt / decrypt tool (`*.enc`, and the base64 inside `EVRYENC1:` text).
This page has everything needed to decrypt them without the app.

All integers are unsigned. "LE" = little-endian, "BE" = big-endian.

## Layout

```
header ‖ chunk_0 ‖ chunk_1 ‖ … ‖ chunk_last
```

### Header

| Offset | Size | Field                                                                           |
| ------ | ---- | ------------------------------------------------------------------------------- |
| 0      | 8    | magic `45 56 52 59 45 4E 43 00` (`"EVRYENC\0"`)                                 |
| 8      | 1    | version = `1`                                                                   |
| 9      | 1    | cipher: `1` AES-256-GCM, `2` ChaCha20-Poly1305, `3` XChaCha20-Poly1305          |
| 10     | 1    | key source: `0` password, `1` key file                                          |
| 11     | 1    | scrypt log2(N) (`0` for key files)                                              |
| 12     | 1    | scrypt r (`0` for key files)                                                    |
| 13     | 1    | scrypt p (`0` for key files)                                                    |
| 14     | 16   | salt (random; used by scrypt or by HKDF, see below)                             |
| 30     | 4    | chunk size C in bytes, u32 LE (the app writes 1 MiB = 1048576)                  |
| 34     | P    | nonce prefix (random). P = nonce length − 5: 7 for ciphers 1–2, 19 for cipher 3 |
| 34+P   | 2    | name length L, u16 LE (≤ 1024)                                                  |
| 36+P   | L    | original file name, UTF-8 (empty for text)                                      |

The header ends at byte `36 + P + L`. **The entire header (all those bytes) is the AAD of every chunk**,
so changing any header field makes every chunk fail to authenticate.

### Key

All three ciphers use a 32-byte key.

- **Password** (key source 0): `key = scrypt(password_utf8, salt, N = 2^logN, r, p, dkLen = 32)`.
  The app writes N = 2^17, r = 8, p = 1.
- **Key file** (key source 1): the key file holds a random 32-byte master key. The per-file key is
  `key = HKDF-SHA256(ikm = master_key, salt = salt, info = "EVRYENC1 file key" ‖ cipher_byte, length = 32)`
  where `cipher_byte` is the single byte at offset 9. The random salt gives every file its own key,
  so reusing one key file for many files never repeats a (key, nonce) pair.

### Chunks (STREAM construction, as in age / Tink)

The plaintext is split into chunks of exactly C bytes; the last chunk holds the remainder
(0..C bytes). An empty input is a single empty final chunk. A plaintext that is an exact multiple
of C ends with a full final chunk (no extra empty chunk).

Chunk `i` (counting from 0) is sealed as

```
nonce_i  = nonce_prefix ‖ u32 BE(i) ‖ last_flag      (last_flag = 0x01 on the final chunk, else 0x00)
chunk_i  = AEAD_encrypt(key, nonce_i, plaintext_i, aad = header) = ciphertext_i ‖ tag (16 bytes)
```

So every chunk but the last is exactly `C + 16` bytes, and the last is `16 .. C + 16` bytes.

### Decrypting

1. Check the magic and version, read the header and its length.
2. Derive the key as above.
3. Split the rest of the file into `C + 16`-byte pieces (the last may be shorter but must be at
   least 16 bytes). Open piece `i` with `nonce_i`, using `last_flag = 1` only for the final piece.
4. Any tag failure means a wrong password/key or a changed file: stop and discard all output.
   Because the counter and last flag are in the nonce, reordered, dropped, truncated or appended
   chunks all fail.

## Text armor

Text mode encrypts the text's UTF-8 bytes into the same container (name empty), then encodes it as

```
"EVRYENC1:" ‖ base64(container)       (standard alphabet, with padding)
```

## Key file

A small UTF-8 JSON file, `*.everything-key`:

```json
{
  "type": "everything-key",
  "v": 1,
  "alg": "aes-256-gcm",
  "key": "<base64 of 32 random bytes>",
  "created": "2026-12-04T10:00:00.000Z"
}
```

`alg` records the cipher selected when the key was made; it is informational. The cipher actually
used for a file is always the one in that file's header.

## Implementations

There are two implementations of this format, and they must stay byte-for-byte identical:

- **JS** (`packages/crypto`): the reference. It is used for text, on iOS, on the web, and as the fallback.
- **Native** (`apps/mobile/modules/file-crypto`, Android): scrypt plus the chunk loop in
  `EvryCrypto.java`, using the platform's AES-GCM and ChaCha20-Poly1305. HChaCha20 is
  done in Java. Headers and HKDF stay in JS.

`apps/mobile/modules/file-crypto/jvm-check/run.sh` checks the native core on a desktop JDK with
these tests:

- the RFC 7914 scrypt vectors and the HChaCha20 vector
- JS-made files for every cipher: it opens them, and must re-seal them to identical bytes
- wrong-key, tamper, truncation and reorder cases
