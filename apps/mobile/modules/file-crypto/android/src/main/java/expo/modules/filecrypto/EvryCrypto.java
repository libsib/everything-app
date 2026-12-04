package expo.modules.filecrypto;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.GeneralSecurityException;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Native half of the EVRYENC v1 format (see src/features/file-encrypt/FORMAT.md):
 * scrypt key derivation and the chunked STREAM AEAD. Plain Java with no Android
 * imports, so it can be compiled and checked on a desktop JDK (see ../../jvm-check).
 * The JS side builds and parses headers; this class only gets raw bytes and numbers.
 */
public final class EvryCrypto {
  private EvryCrypto() {}

  public static final int AES_256_GCM = 1;
  public static final int CHACHA20_POLY1305 = 2;
  public static final int XCHACHA20_POLY1305 = 3;

  static final int TAG_LENGTH = 16;
  static final int KEY_LENGTH = 32;
  static final int MAX_CHUNK_SIZE = 16 * 1024 * 1024;

  /** Progress (0..1) and cancellation hooks. Both are called from the worker thread. */
  public interface Listener {
    void progress(double fraction);

    boolean cancelled();
  }

  /** A failure with a stable code the JS side maps to a user-facing message. */
  public static final class Failure extends Exception {
    public final String code;

    Failure(String code, String message) {
      super(message);
      this.code = code;
    }
  }

  static Failure cancelled() {
    return new Failure("ERR_CANCELLED", "Cancelled");
  }

  // ---------------------------------------------------------------- scrypt (RFC 7914)

  /** scrypt(password, salt, N = 2^logN, r, p, dkLen). Uses 128 * r * N bytes of memory. */
  public static byte[] scrypt(
      byte[] password, byte[] salt, int logN, int r, int p, int dkLen, Listener listener)
      throws Failure, GeneralSecurityException {
    if (logN < 1 || logN > 20 || r < 1 || r > 32 || p < 1 || p > 16 || dkLen < 1) {
      throw new Failure("ERR_PARAMS", "Unsupported scrypt settings.");
    }
    final int n = 1 << logN;
    final int blockInts = 32 * r;
    byte[] b = pbkdf2Sha256(password, salt, p * 128 * r);
    int[] v = new int[blockInts * n];
    int[] x = new int[blockInts];
    int[] y = new int[blockInts];
    int[] t = new int[16];
    final long total = 2L * n * p;
    long done = 0;
    for (int i = 0; i < p; i++) {
      int bi = i * 128 * r;
      for (int k = 0; k < blockInts; k++) x[k] = le32(b, bi + 4 * k);
      for (int j = 0; j < n; j++) {
        System.arraycopy(x, 0, v, j * blockInts, blockInts);
        blockMix(x, y, t, r);
        if ((++done & 0x3fff) == 0) tick(listener, done, total);
      }
      for (int j = 0; j < n; j++) {
        int idx = x[(2 * r - 1) * 16] & (n - 1);
        int base = idx * blockInts;
        for (int k = 0; k < blockInts; k++) x[k] ^= v[base + k];
        blockMix(x, y, t, r);
        if ((++done & 0x3fff) == 0) tick(listener, done, total);
      }
      for (int k = 0; k < blockInts; k++) putLe32(b, bi + 4 * k, x[k]);
    }
    Arrays.fill(v, 0);
    byte[] out = pbkdf2Sha256(password, b, dkLen);
    Arrays.fill(b, (byte) 0);
    if (listener != null) listener.progress(1.0);
    return out;
  }

  private static void tick(Listener listener, long done, long total) throws Failure {
    if (listener == null) return;
    if (listener.cancelled()) throw cancelled();
    listener.progress((double) done / total);
  }

  /** BlockMix_salsa20/8 on b (32r ints), using y (32r ints) and t (16 ints) as scratch. */
  private static void blockMix(int[] b, int[] y, int[] t, int r) {
    System.arraycopy(b, (2 * r - 1) * 16, t, 0, 16);
    for (int i = 0; i < 2 * r; i++) {
      for (int k = 0; k < 16; k++) t[k] ^= b[i * 16 + k];
      salsa8(t);
      System.arraycopy(t, 0, y, i * 16, 16);
    }
    for (int i = 0; i < r; i++) {
      System.arraycopy(y, (2 * i) * 16, b, i * 16, 16);
      System.arraycopy(y, (2 * i + 1) * 16, b, (i + r) * 16, 16);
    }
  }

  private static void salsa8(int[] b) {
    int x0 = b[0], x1 = b[1], x2 = b[2], x3 = b[3], x4 = b[4], x5 = b[5], x6 = b[6], x7 = b[7];
    int x8 = b[8], x9 = b[9], x10 = b[10], x11 = b[11], x12 = b[12], x13 = b[13], x14 = b[14];
    int x15 = b[15];
    for (int i = 0; i < 8; i += 2) {
      x4 ^= Integer.rotateLeft(x0 + x12, 7);
      x8 ^= Integer.rotateLeft(x4 + x0, 9);
      x12 ^= Integer.rotateLeft(x8 + x4, 13);
      x0 ^= Integer.rotateLeft(x12 + x8, 18);
      x9 ^= Integer.rotateLeft(x5 + x1, 7);
      x13 ^= Integer.rotateLeft(x9 + x5, 9);
      x1 ^= Integer.rotateLeft(x13 + x9, 13);
      x5 ^= Integer.rotateLeft(x1 + x13, 18);
      x14 ^= Integer.rotateLeft(x10 + x6, 7);
      x2 ^= Integer.rotateLeft(x14 + x10, 9);
      x6 ^= Integer.rotateLeft(x2 + x14, 13);
      x10 ^= Integer.rotateLeft(x6 + x2, 18);
      x3 ^= Integer.rotateLeft(x15 + x11, 7);
      x7 ^= Integer.rotateLeft(x3 + x15, 9);
      x11 ^= Integer.rotateLeft(x7 + x3, 13);
      x15 ^= Integer.rotateLeft(x11 + x7, 18);
      x1 ^= Integer.rotateLeft(x0 + x3, 7);
      x2 ^= Integer.rotateLeft(x1 + x0, 9);
      x3 ^= Integer.rotateLeft(x2 + x1, 13);
      x0 ^= Integer.rotateLeft(x3 + x2, 18);
      x6 ^= Integer.rotateLeft(x5 + x4, 7);
      x7 ^= Integer.rotateLeft(x6 + x5, 9);
      x4 ^= Integer.rotateLeft(x7 + x6, 13);
      x5 ^= Integer.rotateLeft(x4 + x7, 18);
      x11 ^= Integer.rotateLeft(x10 + x9, 7);
      x8 ^= Integer.rotateLeft(x11 + x10, 9);
      x9 ^= Integer.rotateLeft(x8 + x11, 13);
      x10 ^= Integer.rotateLeft(x9 + x8, 18);
      x12 ^= Integer.rotateLeft(x15 + x14, 7);
      x13 ^= Integer.rotateLeft(x12 + x15, 9);
      x14 ^= Integer.rotateLeft(x13 + x12, 13);
      x15 ^= Integer.rotateLeft(x14 + x13, 18);
    }
    b[0] += x0; b[1] += x1; b[2] += x2; b[3] += x3; b[4] += x4; b[5] += x5; b[6] += x6;
    b[7] += x7; b[8] += x8; b[9] += x9; b[10] += x10; b[11] += x11; b[12] += x12;
    b[13] += x13; b[14] += x14; b[15] += x15;
  }

  /** PBKDF2-HMAC-SHA256 with one iteration (all scrypt needs). */
  static byte[] pbkdf2Sha256(byte[] password, byte[] salt, int dkLen)
      throws GeneralSecurityException {
    Mac mac = Mac.getInstance("HmacSHA256");
    // HMAC zero-pads keys to the block size, so an empty key equals a single zero byte;
    // SecretKeySpec refuses empty keys.
    mac.init(new SecretKeySpec(password.length == 0 ? new byte[1] : password, "HmacSHA256"));
    byte[] out = new byte[dkLen];
    byte[] counter = new byte[4];
    for (int block = 1, at = 0; at < dkLen; block++) {
      counter[0] = (byte) (block >>> 24);
      counter[1] = (byte) (block >>> 16);
      counter[2] = (byte) (block >>> 8);
      counter[3] = (byte) block;
      mac.update(salt);
      byte[] u = mac.doFinal(counter);
      int take = Math.min(u.length, dkLen - at);
      System.arraycopy(u, 0, out, at, take);
      at += take;
    }
    return out;
  }

  // ---------------------------------------------------------------- AEAD

  private static volatile String chachaName;

  /** Conscrypt (Android 9+) and the desktop JDK name ChaCha20-Poly1305 differently. */
  private static Cipher chachaCipher() throws GeneralSecurityException {
    String known = chachaName;
    if (known != null) return Cipher.getInstance(known);
    GeneralSecurityException last = null;
    for (String name : new String[] {"ChaCha20/Poly1305/NoPadding", "ChaCha20-Poly1305"}) {
      try {
        Cipher c = Cipher.getInstance(name);
        chachaName = name;
        return c;
      } catch (GeneralSecurityException e) {
        last = e;
      }
    }
    throw last;
  }

  /** True when this device can run the given cipher natively. */
  public static boolean supports(int cipher) {
    try {
      switch (cipher) {
        case AES_256_GCM:
          Cipher.getInstance("AES/GCM/NoPadding");
          return true;
        case CHACHA20_POLY1305:
        case XCHACHA20_POLY1305:
          chachaCipher();
          return true;
        default:
          return false;
      }
    } catch (GeneralSecurityException e) {
      return false;
    }
  }

  static int nonceLength(int cipher) throws Failure {
    switch (cipher) {
      case AES_256_GCM:
      case CHACHA20_POLY1305:
        return 12;
      case XCHACHA20_POLY1305:
        return 24;
      default:
        throw new Failure("ERR_PARAMS", "Unknown algorithm.");
    }
  }

  /** One AEAD call: returns ciphertext‖tag (encrypt) or plaintext (decrypt). */
  static byte[] aead(
      boolean encrypt, int cipher, byte[] key, byte[] nonce, byte[] aad, byte[] in, int len)
      throws GeneralSecurityException {
    int mode = encrypt ? Cipher.ENCRYPT_MODE : Cipher.DECRYPT_MODE;
    Cipher c;
    switch (cipher) {
      case AES_256_GCM:
        c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(TAG_LENGTH * 8, nonce));
        break;
      case CHACHA20_POLY1305:
        c = chachaCipher();
        c.init(mode, new SecretKeySpec(key, "ChaCha20"), new IvParameterSpec(nonce));
        break;
      case XCHACHA20_POLY1305:
        {
          byte[] subKey = hchacha20(key, Arrays.copyOfRange(nonce, 0, 16));
          byte[] n12 = new byte[12];
          System.arraycopy(nonce, 16, n12, 4, 8);
          c = chachaCipher();
          c.init(mode, new SecretKeySpec(subKey, "ChaCha20"), new IvParameterSpec(n12));
          Arrays.fill(subKey, (byte) 0);
          break;
        }
      default:
        throw new GeneralSecurityException("Unknown algorithm");
    }
    c.updateAAD(aad);
    return c.doFinal(in, 0, len);
  }

  /** HChaCha20 (draft-irtf-cfrg-xchacha): 32-byte key + 16-byte nonce -> 32-byte subkey. */
  static byte[] hchacha20(byte[] key, byte[] nonce16) {
    int[] s = new int[16];
    s[0] = 0x61707865;
    s[1] = 0x3320646e;
    s[2] = 0x79622d32;
    s[3] = 0x6b206574;
    for (int i = 0; i < 8; i++) s[4 + i] = le32(key, 4 * i);
    for (int i = 0; i < 4; i++) s[12 + i] = le32(nonce16, 4 * i);
    for (int i = 0; i < 10; i++) {
      qr(s, 0, 4, 8, 12);
      qr(s, 1, 5, 9, 13);
      qr(s, 2, 6, 10, 14);
      qr(s, 3, 7, 11, 15);
      qr(s, 0, 5, 10, 15);
      qr(s, 1, 6, 11, 12);
      qr(s, 2, 7, 8, 13);
      qr(s, 3, 4, 9, 14);
    }
    byte[] out = new byte[32];
    for (int i = 0; i < 4; i++) putLe32(out, 4 * i, s[i]);
    for (int i = 0; i < 4; i++) putLe32(out, 16 + 4 * i, s[12 + i]);
    return out;
  }

  private static void qr(int[] s, int a, int b, int c, int d) {
    s[a] += s[b];
    s[d] = Integer.rotateLeft(s[d] ^ s[a], 16);
    s[c] += s[d];
    s[b] = Integer.rotateLeft(s[b] ^ s[c], 12);
    s[a] += s[b];
    s[d] = Integer.rotateLeft(s[d] ^ s[a], 8);
    s[c] += s[d];
    s[b] = Integer.rotateLeft(s[b] ^ s[c], 7);
  }

  /** STREAM nonce: prefix ‖ u32 BE counter ‖ u8 last-flag. */
  static byte[] chunkNonce(byte[] prefix, long counter, boolean last) throws Failure {
    if (counter < 0 || counter > 0xffffffffL) throw new Failure("ERR_TOO_LARGE", "File is too large.");
    byte[] n = new byte[prefix.length + 5];
    System.arraycopy(prefix, 0, n, 0, prefix.length);
    n[prefix.length] = (byte) (counter >>> 24);
    n[prefix.length + 1] = (byte) (counter >>> 16);
    n[prefix.length + 2] = (byte) (counter >>> 8);
    n[prefix.length + 3] = (byte) counter;
    n[prefix.length + 4] = (byte) (last ? 1 : 0);
    return n;
  }

  private static void checkStream(int cipher, byte[] key, byte[] prefix, int chunkSize)
      throws Failure {
    if (key.length != KEY_LENGTH) throw new Failure("ERR_PARAMS", "The key must be 32 bytes.");
    if (prefix.length != nonceLength(cipher) - 5) {
      throw new Failure("ERR_PARAMS", "Bad nonce prefix length.");
    }
    if (chunkSize < 1 || chunkSize > MAX_CHUNK_SIZE) {
      throw new Failure("ERR_PARAMS", "Bad chunk size.");
    }
  }

  // ---------------------------------------------------------------- streams

  /**
   * Writes header then the sealed chunks of `in` to `out`. The last chunk is found by
   * reading one chunk ahead, so the input length doesn't need to be known (content://).
   * `totalBytes` is only used for progress (pass <= 0 if unknown).
   */
  public static void seal(
      InputStream in,
      OutputStream out,
      byte[] header,
      int cipher,
      byte[] key,
      byte[] prefix,
      int chunkSize,
      long totalBytes,
      Listener listener)
      throws Failure, IOException, GeneralSecurityException {
    checkStream(cipher, key, prefix, chunkSize);
    out.write(header);
    byte[] cur = new byte[chunkSize];
    byte[] next = new byte[chunkSize];
    int curLen = readFully(in, cur);
    long counter = 0;
    long done = 0;
    while (true) {
      if (listener != null && listener.cancelled()) throw cancelled();
      int nextLen = curLen == chunkSize ? readFully(in, next) : 0;
      boolean last = nextLen == 0;
      out.write(aead(true, cipher, key, chunkNonce(prefix, counter, last), header, cur, curLen));
      counter++;
      done += curLen;
      if (listener != null && totalBytes > 0) {
        listener.progress(Math.min(1.0, (double) done / totalBytes));
      }
      if (last) break;
      byte[] swap = cur;
      cur = next;
      next = swap;
      curLen = nextLen;
    }
    Arrays.fill(cur, (byte) 0);
    Arrays.fill(next, (byte) 0);
    if (listener != null) listener.progress(1.0);
  }

  /**
   * Reads `in` from the very start of the encrypted file: checks the header bytes match
   * `header` (the AAD the JS side parsed), then opens each chunk into `out`.
   * Fails with ERR_WRONG_SECRET if the first chunk won't open, ERR_DAMAGED after that.
   */
  public static void open(
      InputStream in,
      OutputStream out,
      byte[] header,
      int cipher,
      byte[] key,
      byte[] prefix,
      int chunkSize,
      long totalBytes,
      Listener listener)
      throws Failure, IOException {
    checkStream(cipher, key, prefix, chunkSize);
    byte[] head = new byte[header.length];
    if (readFully(in, head) != header.length || !Arrays.equals(head, header)) {
      throw damaged();
    }
    final int full = chunkSize + TAG_LENGTH;
    byte[] cur = new byte[full];
    byte[] next = new byte[full];
    int curLen = readFully(in, cur);
    long counter = 0;
    long done = header.length;
    while (true) {
      if (listener != null && listener.cancelled()) throw cancelled();
      if (curLen < TAG_LENGTH) throw damaged();
      int nextLen = curLen == full ? readFully(in, next) : 0;
      boolean last = nextLen == 0;
      byte[] plain;
      try {
        plain = aead(false, cipher, key, chunkNonce(prefix, counter, last), header, cur, curLen);
      } catch (GeneralSecurityException e) {
        // The first chunk is where a wrong key shows up; later failures mean changed data.
        if (counter == 0) {
          throw new Failure("ERR_WRONG_SECRET", "Wrong password or key, or the file was changed.");
        }
        throw damaged();
      }
      out.write(plain);
      Arrays.fill(plain, (byte) 0);
      counter++;
      done += curLen;
      if (listener != null && totalBytes > 0) {
        listener.progress(Math.min(1.0, (double) done / totalBytes));
      }
      if (last) break;
      byte[] swap = cur;
      cur = next;
      next = swap;
      curLen = nextLen;
    }
    if (listener != null) listener.progress(1.0);
  }

  private static Failure damaged() {
    return new Failure(
        "ERR_DAMAGED", "The file is damaged, incomplete or was changed. Nothing was saved.");
  }

  /** Reads until `buf` is full or the stream ends; returns the byte count. */
  static int readFully(InputStream in, byte[] buf) throws IOException {
    int filled = 0;
    while (filled < buf.length) {
      int n = in.read(buf, filled, buf.length - filled);
      if (n < 0) break;
      filled += n;
    }
    return filled;
  }

  private static int le32(byte[] b, int at) {
    return (b[at] & 0xff)
        | (b[at + 1] & 0xff) << 8
        | (b[at + 2] & 0xff) << 16
        | (b[at + 3] & 0xff) << 24;
  }

  private static void putLe32(byte[] b, int at, int v) {
    b[at] = (byte) v;
    b[at + 1] = (byte) (v >>> 8);
    b[at + 2] = (byte) (v >>> 16);
    b[at + 3] = (byte) (v >>> 24);
  }
}
