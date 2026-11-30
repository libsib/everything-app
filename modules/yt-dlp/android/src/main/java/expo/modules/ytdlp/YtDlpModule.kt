package expo.modules.ytdlp

import android.content.Context
import android.net.Uri
import android.os.Bundle
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

class YtDlpModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val executor = Executors.newCachedThreadPool()
  private val cancelledJobs = ConcurrentHashMap.newKeySet<String>()
  private val initLock = Any()

  @Volatile private var initialized = false

  override fun definition() = ModuleDefinition {
    Name("YtDlp")

    Events("onProgress")

    AsyncFunction("getInfoAsync") { url: String, promise: Promise ->
      executor.execute {
        try {
          ensureInitialized()
          val request = YoutubeDLRequest(url.trim()).apply {
            addOption("--no-playlist")
          }
          val info = YoutubeDL.getInstance().getInfo(request)
          promise.resolve(
            mapOf(
              "title" to (info.title ?: "Video"),
              "uploader" to (info.uploader ?: ""),
              "durationSec" to info.duration.toDouble(),
              "thumbnail" to (info.thumbnail ?: "")
            )
          )
        } catch (e: Throwable) {
          promise.reject("ERR_INFO", cleanError(e, "Could not fetch video details."), e)
        }
      }
    }

    AsyncFunction("downloadAsync") {
      url: String,
      outputDirUri: String,
      preset: String,
      jobId: String,
      promise: Promise ->
      cancelledJobs.remove(jobId)
      executor.execute {
        val outputDir = resolveDir(outputDirUri)
        val jobDir = File(outputDir, "ytdl-$jobId")
        jobDir.mkdirs()

        try {
          ensureInitialized()
          val request = buildDownloadRequest(url.trim(), jobDir, preset)
          YoutubeDL.getInstance().execute(request, jobId) { progress, etaInSeconds, line ->
            if (!cancelledJobs.contains(jobId)) {
              val fraction = if (progress >= 0f) (progress / 100.0).coerceIn(0.0, 1.0) else 0.0
              emitProgress(jobId, fraction, etaInSeconds.toDouble(), line)
            }
          }

          if (cancelledJobs.contains(jobId)) {
            jobDir.deleteRecursively()
            promise.reject("ERR_CANCELLED", "Download cancelled", null)
            return@execute
          }

          val downloaded = findDownloadedFile(jobDir)
            ?: throw IllegalStateException("Download finished, but no output file was produced.")

          val finalFile = moveToOutputDir(downloaded, outputDir)
          jobDir.deleteRecursively()

          val mimeType = if (preset == "audio" || finalFile.extension.equals("m4a", ignoreCase = true)) {
            "audio/mp4"
          } else {
            "video/mp4"
          }

          emitProgress(jobId, 1.0, 0.0, "Done")
          promise.resolve(
            mapOf(
              "uri" to Uri.fromFile(finalFile).toString(),
              "name" to finalFile.name,
              "size" to finalFile.length(),
              "mimeType" to mimeType
            )
          )
        } catch (e: Throwable) {
          jobDir.deleteRecursively()
          if (cancelledJobs.contains(jobId)) {
            promise.reject("ERR_CANCELLED", "Download cancelled", e)
          } else {
            promise.reject("ERR_DOWNLOAD", cleanError(e, "Download failed."), e)
          }
        } finally {
          cancelledJobs.remove(jobId)
        }
      }
    }

    Function("cancel") { jobId: String ->
      cancelledJobs.add(jobId)
      executor.execute {
        try {
          YoutubeDL.getInstance().destroyProcessById(jobId)
        } catch (_: Throwable) {}
      }
    }

    AsyncFunction("updateAsync") { promise: Promise ->
      executor.execute {
        try {
          ensureInitialized()
          val status = YoutubeDL.getInstance().updateYoutubeDL(
            context.applicationContext,
            YoutubeDL.UpdateChannel.STABLE
          )
          val mapped = if (status == YoutubeDL.UpdateStatus.DONE) "done" else "already_up_to_date"
          promise.resolve(mapped)
        } catch (e: Throwable) {
          promise.reject("ERR_UPDATE", cleanError(e, "Could not update yt-dlp."), e)
        }
      }
    }

    OnDestroy {
      executor.shutdownNow()
    }
  }

  private fun ensureInitialized() {
    if (initialized) return
    synchronized(initLock) {
      if (initialized) return
      val appCtx = context.applicationContext
      YoutubeDL.getInstance().init(appCtx)
      FFmpeg.getInstance().init(appCtx)
      initialized = true
    }
  }

  private fun resolveDir(dirUri: String): File {
    val parsed = Uri.parse(dirUri)
    val path = if (parsed.scheme == "file") parsed.path else dirUri
    require(!path.isNullOrBlank()) { "Invalid output directory" }
    val dir = File(path)
    dir.mkdirs()
    return dir
  }

  private fun buildDownloadRequest(url: String, jobDir: File, preset: String): YoutubeDLRequest {
    return YoutubeDLRequest(url).apply {
      addOption("--no-playlist")
      addOption("--no-mtime")
      addOption("--restrict-filenames")
      addOption("-o", "${jobDir.absolutePath}/%(title).80s.%(ext)s")

      when (preset) {
        "audio" -> {
          addOption("-x")
          addOption("--audio-format", "m4a")
          addOption("--audio-quality", "0")
        }
        "1080" -> {
          addOption("-f", "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[height<=1080][ext=mp4]/bv*[height<=1080]+ba/b[height<=1080]/b")
          addOption("--merge-output-format", "mp4")
        }
        "720" -> {
          addOption("-f", "bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/bv*[height<=720]+ba/b[height<=720]/b")
          addOption("--merge-output-format", "mp4")
        }
        "480" -> {
          addOption("-f", "bv*[height<=480][ext=mp4]+ba[ext=m4a]/b[height<=480][ext=mp4]/bv*[height<=480]+ba/b[height<=480]/b")
          addOption("--merge-output-format", "mp4")
        }
        else -> {
          addOption("-f", "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b")
          addOption("--merge-output-format", "mp4")
        }
      }
    }
  }

  private fun findDownloadedFile(jobDir: File): File? {
    return jobDir
      .listFiles()
      ?.filter {
        it.isFile &&
          !it.name.endsWith(".part", ignoreCase = true) &&
          !it.name.endsWith(".ytdl", ignoreCase = true)
      }
      ?.maxByOrNull { it.length() }
  }

  private fun moveToOutputDir(source: File, outputDir: File): File {
    val base = source.nameWithoutExtension.ifBlank { "video" }
    val ext = if (source.extension.isNotBlank()) ".${source.extension}" else ""
    var target = File(outputDir, "${base}-${java.lang.Long.toString(System.currentTimeMillis(), 36)}$ext")
    if (target.exists()) target.delete()
    if (!source.renameTo(target)) {
      source.copyTo(target, overwrite = true)
      source.delete()
    }
    return target
  }

  private fun emitProgress(jobId: String, progress: Double, etaSec: Double, line: String) {
    sendEvent(
      "onProgress",
      Bundle().apply {
        putString("jobId", jobId)
        putDouble("progress", progress)
        putDouble("etaSec", etaSec)
        putString("line", line)
      }
    )
  }

  private fun cleanError(e: Throwable, fallback: String): String {
    val msg = e.message?.trim()
    if (msg.isNullOrEmpty()) return fallback
    return msg.lineSequence().lastOrNull { it.contains("ERROR:") }?.removePrefix("ERROR:")?.trim()
      ?: msg
  }
}
