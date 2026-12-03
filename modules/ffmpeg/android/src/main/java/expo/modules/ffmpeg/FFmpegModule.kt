package expo.modules.ffmpeg

import android.content.Context
import android.os.Bundle
import com.yausername.ffmpeg.FFmpeg
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * Generic runner for the FFmpeg binary bundled by youtubedl-android (`libffmpeg.so` in
 * nativeLibraryDir, its shared libs unpacked by FFmpeg.init) as a child process.
 * Callers build the full argument list; file arguments must be plain local paths.
 */
class FFmpegModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val executor = Executors.newCachedThreadPool()
  private val processes = ConcurrentHashMap<String, Process>()
  private val cancelled = ConcurrentHashMap.newKeySet<String>()

  @Volatile private var initialized = false

  override fun definition() = ModuleDefinition {
    Name("FFmpeg")

    Events("onProgress")

    AsyncFunction("runAsync") {
      args: List<String>,
      jobId: String,
      durationSec: Double,
      promise: Promise ->
      cancelled.remove(jobId)
      executor.execute {
        try {
          ensureInitialized()
          val cmd = listOf(ffmpegBinary().absolutePath) + args
          val pb = ProcessBuilder(cmd).redirectErrorStream(true)
          pb.environment()["LD_LIBRARY_PATH"] = File(ffmpegDir(), "usr/lib").absolutePath
          val process = pb.start()
          processes[jobId] = process
          // cancel() may have landed between start() and registering the process.
          if (cancelled.contains(jobId)) process.destroy()

          // FFmpeg reports "time=HH:MM:SS.xx" on stderr (merged into stdout here).
          val timeRe = Regex("time=(\\d+):(\\d+):(\\d+(?:\\.\\d+)?)")
          val tail = ArrayDeque<String>()
          var lastPercent = -1
          process.inputStream.bufferedReader().useLines { lines ->
            for (line in lines) {
              if (tail.size >= TAIL_LINES) tail.removeFirst()
              tail.addLast(line)
              if (durationSec <= 0.0) continue
              val m = timeRe.findAll(line).lastOrNull() ?: continue
              val (h, mi, s) = m.destructured
              val t = h.toDouble() * 3600 + mi.toDouble() * 60 + s.toDouble()
              val progress = (t / durationSec).coerceIn(0.0, 0.99)
              val percent = (progress * 100).toInt()
              if (percent != lastPercent) {
                lastPercent = percent
                emitProgress(jobId, progress)
              }
            }
          }
          val code = process.waitFor()
          processes.remove(jobId)

          if (cancelled.contains(jobId)) {
            promise.reject("ERR_CANCELLED", "Cancelled", null)
            return@execute
          }
          if (code == 0) emitProgress(jobId, 1.0)
          promise.resolve(mapOf("code" to code, "log" to tail.joinToString("\n")))
        } catch (e: Throwable) {
          if (cancelled.contains(jobId)) {
            promise.reject("ERR_CANCELLED", "Cancelled", e)
          } else {
            promise.reject("ERR_FFMPEG", e.message ?: "Could not run FFmpeg.", e)
          }
        } finally {
          processes.remove(jobId)
          cancelled.remove(jobId)
        }
      }
    }

    Function("cancel") { jobId: String ->
      cancelled.add(jobId)
      processes.remove(jobId)?.destroy()
    }

    OnDestroy {
      processes.values.forEach { it.destroy() }
      executor.shutdownNow()
    }
  }

  @Synchronized
  private fun ensureInitialized() {
    if (initialized) return
    FFmpeg.getInstance().init(context.applicationContext)
    initialized = true
  }

  private fun ffmpegBinary(): File =
    File(context.applicationInfo.nativeLibraryDir, "libffmpeg.so").also {
      require(it.exists()) { "FFmpeg is missing from this build." }
    }

  /** Mirrors FFmpeg.init: <noBackupFilesDir>/youtubedl-android/packages/ffmpeg */
  private fun ffmpegDir(): File =
    File(File(File(context.noBackupFilesDir, "youtubedl-android"), "packages"), "ffmpeg")

  private fun emitProgress(jobId: String, progress: Double) {
    sendEvent(
      "onProgress",
      Bundle().apply {
        putString("jobId", jobId)
        putDouble("progress", progress)
      }
    )
  }

  private companion object {
    const val TAIL_LINES = 20
  }
}
