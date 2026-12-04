import expo.modules.filecrypto.EvryCrypto;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;

/** Desktop checks for EvryCrypto. Run ./run.sh (needs bun + a JDK 11+). */
public class EvryCryptoCheck {
  static int passed = 0;

  static void check(boolean ok, String name) {
    if (!ok) throw new AssertionError("FAIL " + name);
    passed++;
  }

  static byte[] hex(String s) {
    return HexFormat.of().parseHex(s.replace(" ", ""));
  }

  static byte[] b64(String s) {
    return Base64.getDecoder().decode(s);
  }

  static String code(Runnable r) {
    try {
      r.run();
      return "ok";
    } catch (RuntimeException e) {
      return e.getCause() instanceof EvryCrypto.Failure f ? f.code : e.toString();
    }
  }

  static byte[] open(byte[] file, byte[] header, int cipher, byte[] key, byte[] prefix, int cs) {
    try {
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      EvryCrypto.open(new ByteArrayInputStream(file), out, header, cipher, key, prefix, cs, file.length, null);
      return out.toByteArray();
    } catch (Exception e) {
      throw new RuntimeException(e);
    }
  }

  static byte[] seal(byte[] plain, byte[] header, int cipher, byte[] key, byte[] prefix, int cs) {
    try {
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      EvryCrypto.seal(new ByteArrayInputStream(plain), out, header, cipher, key, prefix, cs, plain.length, null);
      return out.toByteArray();
    } catch (Exception e) {
      throw new RuntimeException(e);
    }
  }

  public static void main(String[] args) throws Exception {
    Path dir = Path.of(args[0]);

    // RFC 7914 §12 test vectors.
    check(Arrays.equals(
        EvryCrypto.scrypt(new byte[0], new byte[0], 4, 1, 1, 64, null),
        hex("77d6576238657b203b19ca42c18a0497f16b4844e3074ae8dfdffa3fede21442fcd0069ded0948f8326a753a0fc81f17e8d3e0fb2e0d3628cf35e20c38d18906")),
        "scrypt RFC vector 1");
    check(Arrays.equals(
        EvryCrypto.scrypt("password".getBytes(), "NaCl".getBytes(), 10, 8, 16, 64, null),
        hex("fdbabe1c9d3472007856e7190d01e9fe7c6ad7cbc8237830e77376634b3731622eaf30d92e22a3886ff109279d9830dac727afb94a83ee6d8360cbdfa2cc0640")),
        "scrypt RFC vector 2");

    // draft-irtf-cfrg-xchacha-03 §2.2.1
    byte[] k = new byte[32];
    for (int i = 0; i < 32; i++) k[i] = (byte) i;
    var m = EvryCrypto.class.getDeclaredMethod("hchacha20", byte[].class, byte[].class);
    m.setAccessible(true);
    check(Arrays.equals((byte[]) m.invoke(null, k, hex("000000090000004a0000000031415927")),
        hex("82413b4227b27bfed30e42508a877d73a0f9e4d58a74a853c12ec41326d3ecdc")), "HChaCha20 vector");

    // The real app setting, against noble's output.
    String[] s17 = Files.readString(dir.resolve("scrypt17.txt")).trim().split(" ");
    long t0 = System.nanoTime();
    double[] lastProgress = {0};
    byte[] key17 = EvryCrypto.scrypt(b64(s17[0]), b64(s17[1]), 17, 8, 1, 32, new EvryCrypto.Listener() {
      public void progress(double f) { lastProgress[0] = f; }
      public boolean cancelled() { return false; }
    });
    long ms = (System.nanoTime() - t0) / 1_000_000;
    check(Arrays.equals(key17, b64(s17[2])), "scrypt N=2^17 matches noble");
    check(lastProgress[0] == 1.0, "scrypt reports progress to 1");
    System.out.println("scrypt N=2^17 r=8 on this JVM: " + ms + " ms");

    // Cancel during scrypt.
    try {
      EvryCrypto.scrypt(b64(s17[0]), b64(s17[1]), 17, 8, 1, 32, new EvryCrypto.Listener() {
        public void progress(double f) {}
        public boolean cancelled() { return true; }
      });
      check(false, "scrypt cancel");
    } catch (EvryCrypto.Failure f) {
      check(f.code.equals("ERR_CANCELLED"), "scrypt cancel");
    }

    List<String> lines = Files.readAllLines(dir.resolve("fixtures.txt"));
    for (String line : lines) {
      if (line.isBlank()) continue;
      String[] f = line.split(" ");
      int cipher = Integer.parseInt(f[0]);
      int cs = Integer.parseInt(f[1]);
      byte[] header = b64(f[2]), key = b64(f[3]), prefix = b64(f[4]), plain = b64(f[5]), file = b64(f[6]);
      String label = "cipher " + cipher + " size " + plain.length + " " + (f[7].equals("-") ? "keyfile" : "password");
      if (!EvryCrypto.supports(cipher)) throw new AssertionError("JVM lacks cipher " + cipher);

      if (!f[7].equals("-")) {
        byte[] derived = EvryCrypto.scrypt(b64(f[7]), b64(f[8]), Integer.parseInt(f[9]),
            Integer.parseInt(f[10]), Integer.parseInt(f[11]), 32, null);
        check(Arrays.equals(derived, key), label + ": scrypt key matches JS");
      }
      check(Arrays.equals(open(file, header, cipher, key, prefix, cs), plain), label + ": opens JS output");
      check(Arrays.equals(seal(plain, header, cipher, key, prefix, cs), file), label + ": seal is byte-identical to JS");

      byte[] wrong = key.clone();
      wrong[0] ^= 1;
      check(code(() -> open(file, header, cipher, wrong, prefix, cs)).equals("ERR_WRONG_SECRET"), label + ": wrong key");

      byte[] tampered = file.clone();
      tampered[tampered.length - 1] ^= 1;
      String tc = code(() -> open(tampered, header, cipher, key, prefix, cs));
      check(tc.equals("ERR_WRONG_SECRET") || tc.equals("ERR_DAMAGED"), label + ": tampered byte");

      byte[] badHeader = file.clone();
      badHeader[header.length - 1] ^= 1;
      check(code(() -> open(badHeader, header, cipher, key, prefix, cs)).equals("ERR_DAMAGED"), label + ": header mismatch");

      int full = cs + 16;
      int body = file.length - header.length;
      if (body > full) {
        // Drop the final chunk: the new last chunk was sealed with last=0, so it must fail.
        int cut = header.length + ((body - 1) / full) * full;
        byte[] truncated = Arrays.copyOf(file, cut);
        check(code(() -> open(truncated, header, cipher, key, prefix, cs)).equals("ERR_DAMAGED"), label + ": truncated at chunk boundary");
        // Swap the first two chunks.
        if (body >= 2 * full) {
          byte[] swapped = file.clone();
          System.arraycopy(file, header.length + full, swapped, header.length, full);
          System.arraycopy(file, header.length, swapped, header.length + full, full);
          check(!code(() -> open(swapped, header, cipher, key, prefix, cs)).equals("ok"), label + ": reordered chunks");
        }
      }
      byte[] cutShort = Arrays.copyOf(file, file.length - 1);
      check(!code(() -> open(cutShort, header, cipher, key, prefix, cs)).equals("ok"), label + ": cut by one byte");
      byte[] extra = Arrays.copyOf(file, file.length + 20);
      check(!code(() -> open(extra, header, cipher, key, prefix, cs)).equals("ok"), label + ": bytes appended");
    }

    System.out.println(passed + " checks passed (" + lines.size() + " JS fixtures)");
  }
}
