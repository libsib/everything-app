package expo.modules.filecrypto

import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * Native speed for the file-encrypt tool: scrypt (Hermes has no JIT, so the JS version
 * is slow on phones) and chunk streaming with the platform's AES-GCM / ChaCha20-Poly1305.
 * All crypto lives in EvryCrypto.java; this class only moves bytes, threads and events.
 */
class FileCryptoModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val executor = Executors.newCachedThreadPool()
  private val cancelledJobs = ConcurrentHashMap.newKeySet<String>()

  override fun definition() = ModuleDefinition {
    Name("FileCrypto")

    Events("onProgress")

    /** Cipher codes (1 AES-GCM, 2 ChaCha20, 3 XChaCha20) this device can run natively. */
    Function("supportedCiphers") {
      listOf(EvryCrypto.AES_256_GCM, EvryCrypto.CHACHA20_POLY1305, EvryCrypto.XCHACHA20_POLY1305)
        .filter { EvryCrypto.supports(it) }
    }

    AsyncFunction("scryptAsync") {
      passwordB64: String,
      saltB64: String,
      logN: Int,
      r: Int,
      p: Int,
      dkLen: Int,
      jobId: String,
      promise: Promise ->
      run(jobId, promise) {
        val password = decode(passwordB64)
        try {
          val key =
            EvryCrypto.scrypt(password, decode(saltB64), logN, r, p, dkLen, listener(jobId))
          encode(key).also { key.fill(0) }
        } finally {
          password.fill(0)
        }
      }
    }

    AsyncFunction("sealFileAsync") { job: StreamJob, promise: Promise ->
      stream(job, promise, seal = true)
    }

    AsyncFunction("openFileAsync") { job: StreamJob, promise: Promise ->
      stream(job, promise, seal = false)
    }

    Function("cancel") { jobId: String -> cancelledJobs.add(jobId) }

    OnDestroy { executor.shutdownNow() }
  }

  private fun stream(job: StreamJob, promise: Promise, seal: Boolean) =
    run(job.jobId, promise) {
      val key = decode(job.keyB64)
      try {
        openInput(job.sourceUri).use { input ->
          openOutput(job.destUri).use { output ->
            val header = decode(job.headerB64)
            val prefix = decode(job.prefixB64)
            val total = job.totalBytes.toLong()
            if (seal) {
              EvryCrypto.seal(
                input, output, header, job.cipher, key, prefix, job.chunkSize, total,
                listener(job.jobId)
              )
            } else {
              EvryCrypto.open(
                input, output, header, job.cipher, key, prefix, job.chunkSize, total,
                listener(job.jobId)
              )
            }
          }
        }
      } finally {
        key.fill(0)
      }
      null
    }

  /** Runs work off the JS thread and maps failures to stable error codes. */
  private fun run(jobId: String, promise: Promise, work: () -> Any?) {
    executor.execute {
      try {
        promise.resolve(work())
      } catch (e: EvryCrypto.Failure) {
        promise.reject(e.code, e.message ?: "Failed", null)
      } catch (e: OutOfMemoryError) {
        promise.reject("ERR_NO_MEMORY", "Not enough free memory.", null)
      } catch (e: Throwable) {
        promise.reject("ERR_CRYPTO", e.message ?: "Encryption failed.", e)
      } finally {
        cancelledJobs.remove(jobId)
      }
    }
  }

  private fun listener(jobId: String) =
    object : EvryCrypto.Listener {
      private var lastPercent = -1

      override fun progress(fraction: Double) {
        val percent = (fraction * 100).toInt()
        if (percent == lastPercent) return
        lastPercent = percent
        sendEvent(
          "onProgress",
          Bundle().apply {
            putString("jobId", jobId)
            putDouble("progress", fraction)
          }
        )
      }

      override fun cancelled() = cancelledJobs.contains(jobId)
    }

  /** file:// and content:// both work through the content resolver. */
  private fun openInput(uri: String): InputStream {
    val stream =
      context.contentResolver.openInputStream(Uri.parse(uri))
        ?: throw IllegalStateException("Could not open the file.")
    return BufferedInputStream(stream, 1 shl 16)
  }

  private fun openOutput(uri: String) =
    BufferedOutputStream(FileOutputStream(File(Uri.parse(uri).path!!)), 1 shl 16)

  private fun decode(b64: String): ByteArray = Base64.decode(b64, Base64.NO_WRAP)

  private fun encode(bytes: ByteArray): String = Base64.encodeToString(bytes, Base64.NO_WRAP)
}

/** Arguments for sealFileAsync / openFileAsync (more than a function's positional limit). */
class StreamJob : Record {
  @Field val sourceUri: String = ""
  /** A file:// uri the output is written to (created or truncated). */
  @Field val destUri: String = ""
  /** The exact header bytes: written first on seal, compared and used as AAD on open. */
  @Field val headerB64: String = ""
  @Field val cipher: Int = 0
  @Field val keyB64: String = ""
  @Field val prefixB64: String = ""
  @Field val chunkSize: Int = 0
  /** Only for progress. */
  @Field val totalBytes: Double = 0.0
  @Field val jobId: String = ""
}
