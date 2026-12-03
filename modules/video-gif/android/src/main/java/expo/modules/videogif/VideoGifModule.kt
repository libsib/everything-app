package expo.modules.videogif

import android.content.Context
import android.net.Uri
import android.os.Bundle
import com.yausername.ffmpeg.FFmpeg
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

class GifOptions : Record {
  @Field val startSec: Double = 0.0
  @Field val durationSec: Double = 3.0
  @Field val width: Int = 480
  @Field val fps: Int = 12
}

/**
 * Runs the FFmpeg binary bundled by youtubedl-android (`libffmpeg.so` in nativeLibraryDir,
 * its shared libs unpacked by FFmpeg.init) as a child process. Two passes in one filter graph:
 * palettegen builds a 256-colour palette for this clip, paletteuse maps frames onto it,
 * which looks far better than GIF's default palette.
 */
class VideoGifModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val executor = Executors.newCachedThreadPool()
  private val processes = ConcurrentHashMap<String, Process>()
  private val cancelled = ConcurrentHashMap.newKeySet<String>()

  @Volatile private var initialized = false

  override fun definition() = ModuleDefinition {
    Name("VideoGif")

    Events("onProgress")

    AsyncFunction("toGifAsync") {
      inputUri: String,
      outputUri: String,
      options: GifOptions,
      jobId: String,
      promise: Promise ->
      cancelled.remove(jobId)
      executor.execute {
        val output = toFile(outputUri)
        try {
          ensureInitialized()
          val input = toFile(inputUri)
          require(input.exists()) { "Video file not found." }
          require(options.durationSec > 0) { "Pick a longer clip." }
          output.parentFile?.mkdirs()

          val filter = String.format(
            Locale.US,
            "fps=%d,scale=%d:-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
            options.fps.coerceIn(1, 30),
            options.width.coerceIn(64, 1080)
          )
          val cmd = listOf(
            ffmpegBinary().absolutePath,
            "-hide_banner", "-nostdin", "-y",
            "-ss", fmt(options.startSec),
            "-t", fmt(options.durationSec),
            "-i", input.absolutePath,
            "-an",
            "-vf", filter,
            "-loop", "0",
            output.absolutePath
          )
          val pb = ProcessBuilder(cmd).redirectErrorStream(true)
          pb.environment()["LD_LIBRARY_PATH"] = File(ffmpegDir(), "usr/lib").absolutePath
          val process = pb.start()
          processes[jobId] = process

          // FFmpeg reports "time=HH:MM:SS.xx" on stderr (merged into stdout here).
          val timeRe = Regex("time=(\\d+):(\\d+):(\\d+(?:\\.\\d+)?)")
          val tail = ArrayDeque<String>()
          process.inputStream.bufferedReader().useLines { lines ->
            for (line in lines) {
              if (tail.size >= 8) tail.removeFirst()
              tail.addLast(line)
              val m = timeRe.findAll(line).lastOrNull() ?: continue
              val (h, mi, s) = m.destructured
              val t = h.toDouble() * 3600 + mi.toDouble() * 60 + s.toDouble()
              emitProgress(jobId, (t / options.durationSec).coerceIn(0.0, 0.99))
            }
          }
          val code = process.waitFor()
          processes.remove(jobId)

          if (cancelled.contains(jobId)) {
            output.delete()
            promise.reject("ERR_CANCELLED", "Cancelled", null)
            return@execute
          }
          if (code != 0 || !output.exists() || output.length() == 0L) {
            output.delete()
            val detail = tail.lastOrNull { it.isNotBlank() }?.trim().orEmpty()
            throw IllegalStateException(
              if (detail.isEmpty()) "FFmpeg failed (code $code)." else "FFmpeg failed: $detail"
            )
          }
          emitProgress(jobId, 1.0)
          promise.resolve(
            mapOf("uri" to Uri.fromFile(output).toString(), "size" to output.length().toDouble())
          )
        } catch (e: Throwable) {
          output.delete()
          if (cancelled.contains(jobId)) {
            promise.reject("ERR_CANCELLED", "Cancelled", e)
          } else {
            promise.reject("ERR_GIF", e.message ?: "Could not make the GIF.", e)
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

  private fun toFile(uri: String): File {
    val parsed = Uri.parse(uri)
    if (parsed.scheme != null && parsed.scheme != "file") {
      throw IllegalArgumentException("Only local files are supported (got ${parsed.scheme}://).")
    }
    return File(parsed.path ?: uri)
  }

  private fun fmt(sec: Double) = String.format(Locale.US, "%.3f", sec.coerceAtLeast(0.0))

  private fun emitProgress(jobId: String, progress: Double) {
    sendEvent(
      "onProgress",
      Bundle().apply {
        putString("jobId", jobId)
        putDouble("progress", progress)
      }
    )
  }
}
