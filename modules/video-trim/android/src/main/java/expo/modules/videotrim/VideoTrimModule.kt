package expo.modules.videotrim

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

@OptIn(UnstableApi::class)
class VideoTrimModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val executor = Executors.newCachedThreadPool()
  private val mainHandler = Handler(Looper.getMainLooper())
  private val activeJobs = ConcurrentHashMap<String, () -> Unit>()

  override fun definition() = ModuleDefinition {
    Name("VideoTrim")

    Events("onProgress")

    AsyncFunction("getThumbnailsAsync") {
      inputUri: String,
      count: Int,
      maxWidth: Int,
      promise: Promise ->
      executor.execute {
        try {
          val uris = extractThumbnails(inputUri, count.coerceIn(1, 24), maxWidth.coerceIn(48, 480))
          promise.resolve(uris)
        } catch (e: Throwable) {
          promise.reject("ERR_THUMBS", e.message ?: "Could not load video thumbnails", e)
        }
      }
    }

    AsyncFunction("trimAsync") {
      inputUri: String,
      outputUri: String,
      startMs: Double,
      endMs: Double,
      includeAudio: Boolean,
      jobId: String,
      promise: Promise ->
      val start = startMs.toLong().coerceAtLeast(0L)
      val end = endMs.toLong()
      if (end <= start) {
        promise.reject("ERR_RANGE", "End time must be after start time.", null)
        return@AsyncFunction
      }

      val outFile = resolveOutputFile(outputUri)
      mainHandler.post {
        startTrimOnMain(inputUri, outFile, start, end, includeAudio, jobId, promise)
      }
    }

    Function("cancel") { jobId: String ->
      mainHandler.post {
        activeJobs.remove(jobId)?.invoke()
      }
    }

    OnDestroy {
      mainHandler.post {
        activeJobs.values.forEach { it.invoke() }
        activeJobs.clear()
      }
      executor.shutdownNow()
    }
  }

  private fun resolveOutputFile(outputUri: String): File {
    val parsed = Uri.parse(outputUri)
    val path = if (parsed.scheme == "file") parsed.path else outputUri
    require(!path.isNullOrBlank()) { "Invalid output path" }
    val file = File(path)
    file.parentFile?.mkdirs()
    if (file.exists()) file.delete()
    return file
  }

  private fun parseInputUri(inputUri: String): Uri {
    val parsed = Uri.parse(inputUri)
    return if (parsed.scheme.isNullOrEmpty()) Uri.fromFile(File(inputUri)) else parsed
  }

  private fun extractThumbnails(inputUri: String, count: Int, maxWidth: Int): List<String> {
    val retriever = MediaMetadataRetriever()
    val dir = File(context.cacheDir, "vtrim-thumbs-${System.currentTimeMillis().toString(36)}")
    dir.mkdirs()

    try {
      val uri = parseInputUri(inputUri)
      if (uri.scheme == "content" || uri.scheme == "file") {
        retriever.setDataSource(context, uri)
      } else {
        retriever.setDataSource(inputUri)
      }

      val durationStr = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)
      val durationMs = durationStr?.toLongOrNull()?.coerceAtLeast(100L) ?: 1000L

      val result = mutableListOf<String>()
      for (i in 0 until count) {
        val timeUs = (((i + 0.5) * durationMs) / count).toLong() * 1000L
        val bitmap =
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            retriever.getScaledFrameAtTime(
              timeUs,
              MediaMetadataRetriever.OPTION_CLOSEST_SYNC,
              maxWidth,
              maxWidth
            )
          } else {
            val raw = retriever.getFrameAtTime(timeUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
            if (raw != null && raw.width > maxWidth) {
              val h = ((raw.height.toDouble() / raw.width.toDouble()) * maxWidth).toInt().coerceAtLeast(1)
              val scaled = Bitmap.createScaledBitmap(raw, maxWidth, h, true)
              if (scaled !== raw) raw.recycle()
              scaled
            } else {
              raw
            }
          }

        if (bitmap != null) {
          val outFile = File(dir, "frame-$i.jpg")
          FileOutputStream(outFile).use { stream ->
            bitmap.compress(Bitmap.CompressFormat.JPEG, 70, stream)
          }
          bitmap.recycle()
          result.add(Uri.fromFile(outFile).toString())
        }
      }
      return result
    } finally {
      try {
        retriever.release()
      } catch (_: Throwable) {}
    }
  }

  private fun startTrimOnMain(
    inputUri: String,
    outFile: File,
    startMs: Long,
    endMs: Long,
    includeAudio: Boolean,
    jobId: String,
    promise: Promise
  ) {
    var settled = false
    val progressHolder = ProgressHolder()
    var transformer: Transformer? = null
    var pollRunnable: Runnable? = null

    fun cleanup() {
      pollRunnable?.let { mainHandler.removeCallbacks(it) }
      activeJobs.remove(jobId)
    }

    val listener = object : Transformer.Listener {
      override fun onCompleted(composition: Composition, exportResult: ExportResult) {
        if (settled) return
        settled = true
        cleanup()
        emitProgress(jobId, 1.0)
        promise.resolve(
          mapOf(
            "uri" to Uri.fromFile(outFile).toString(),
            "size" to outFile.length(),
            "durationMs" to (endMs - startMs).toDouble()
          )
        )
      }

      override fun onError(
        composition: Composition,
        exportResult: ExportResult,
        exportException: ExportException
      ) {
        if (settled) return
        settled = true
        cleanup()
        outFile.delete()
        promise.reject(
          "ERR_TRIM",
          exportException.message ?: "Could not trim this video",
          exportException
        )
      }
    }

    try {
      val clipping = MediaItem.ClippingConfiguration.Builder()
        .setStartPositionMs(startMs)
        .setEndPositionMs(endMs)
        .build()

      val mediaItem = MediaItem.Builder()
        .setUri(parseInputUri(inputUri))
        .setClippingConfiguration(clipping)
        .build()

      val editedItem = EditedMediaItem.Builder(mediaItem)
        .setRemoveAudio(!includeAudio)
        .build()

      val sequence = if (includeAudio) {
        EditedMediaItemSequence.withAudioAndVideoFrom(listOf(editedItem))
      } else {
        EditedMediaItemSequence.withVideoFrom(listOf(editedItem))
      }

      val composition = Composition.Builder(sequence).build()
      val t = Transformer.Builder(context)
        .addListener(listener)
        .build()
      transformer = t

      activeJobs[jobId] = {
        if (!settled) {
          settled = true
          cleanup()
          try {
            t.cancel()
          } catch (_: Throwable) {}
          outFile.delete()
          promise.reject("ERR_CANCELLED", "Trim cancelled", null)
        }
      }

      pollRunnable = object : Runnable {
        override fun run() {
          if (settled) return
          val state = t.getProgress(progressHolder)
          if (state == Transformer.PROGRESS_STATE_AVAILABLE) {
            emitProgress(jobId, progressHolder.progress / 100.0)
          }
          mainHandler.postDelayed(this, 100L)
        }
      }

      t.start(composition, outFile.absolutePath)
      mainHandler.postDelayed(pollRunnable, 100L)
    } catch (e: Throwable) {
      if (!settled) {
        settled = true
        cleanup()
        try {
          transformer?.cancel()
        } catch (_: Throwable) {}
        outFile.delete()
        promise.reject("ERR_TRIM", e.message ?: "Could not start trim", e)
      }
    }
  }

  private fun emitProgress(jobId: String, progress: Double) {
    sendEvent(
      "onProgress",
      Bundle().apply {
        putString("jobId", jobId)
        putDouble("progress", progress.coerceIn(0.0, 1.0))
      }
    )
  }
}
