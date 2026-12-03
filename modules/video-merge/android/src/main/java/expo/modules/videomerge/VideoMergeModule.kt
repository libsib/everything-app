package expo.modules.videomerge

import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

@OptIn(UnstableApi::class)
class VideoMergeModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val executor = Executors.newCachedThreadPool()
  private val mainHandler = Handler(Looper.getMainLooper())
  private val activeJobs = ConcurrentHashMap<String, () -> Unit>()

  override fun definition() = ModuleDefinition {
    Name("VideoMerge")

    Events("onProgress")

    AsyncFunction("getInfoAsync") { inputUri: String, promise: Promise ->
      executor.execute {
        try {
          promise.resolve(readInfo(inputUri))
        } catch (e: Throwable) {
          promise.reject("ERR_INFO", e.message ?: "Could not read this video", e)
        }
      }
    }

    AsyncFunction("mergeAsync") {
      inputUris: List<String>,
      outputUri: String,
      width: Int,
      height: Int,
      keepAudio: Boolean,
      jobId: String,
      promise: Promise ->
      if (inputUris.isEmpty()) {
        promise.reject("ERR_INPUT", "Add at least one video.", null)
        return@AsyncFunction
      }
      if (width < 2 || height < 2) {
        promise.reject("ERR_SIZE", "Invalid output size.", null)
        return@AsyncFunction
      }

      val outFile = resolveOutputFile(outputUri)
      mainHandler.post {
        startMergeOnMain(inputUris, outFile, width, height, keepAudio, jobId, promise)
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

  /** Duration, displayed size (rotation applied) and whether the file has an audio track. */
  private fun readInfo(inputUri: String): Map<String, Any> {
    val retriever = MediaMetadataRetriever()
    try {
      val uri = parseInputUri(inputUri)
      if (uri.scheme == "content" || uri.scheme == "file") {
        retriever.setDataSource(context, uri)
      } else {
        retriever.setDataSource(inputUri)
      }

      fun meta(key: Int) = retriever.extractMetadata(key)?.toIntOrNull() ?: 0

      val durationMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)
        ?.toLongOrNull() ?: 0L
      val rawWidth = meta(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
      val rawHeight = meta(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
      val rotation = meta(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)
      val swap = rotation == 90 || rotation == 270
      val width = if (swap) rawHeight else rawWidth
      val height = if (swap) rawWidth else rawHeight
      val hasAudio =
        retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) == "yes"

      return mapOf(
        "durationMs" to durationMs.toDouble(),
        "width" to width,
        "height" to height,
        "hasAudio" to hasAudio
      )
    } finally {
      try {
        retriever.release()
      } catch (_: Throwable) {}
    }
  }

  private fun startMergeOnMain(
    inputUris: List<String>,
    outFile: File,
    width: Int,
    height: Int,
    keepAudio: Boolean,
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
            "durationMs" to exportResult.durationMs.coerceAtLeast(0L).toDouble()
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
        promise.reject("ERR_MERGE", describeError(exportException), exportException)
      }
    }

    try {
      // Every clip is scaled to fit the same frame and padded (letterboxed) instead of
      // stretched, so mixed orientations and resolutions concatenate cleanly.
      val presentation =
        Presentation.createForWidthAndHeight(width, height, Presentation.LAYOUT_SCALE_TO_FIT)
      val effects = Effects(emptyList(), listOf(presentation))

      val items = inputUris.map { uri ->
        EditedMediaItem.Builder(MediaItem.fromUri(parseInputUri(uri)))
          .setRemoveAudio(!keepAudio)
          .setEffects(effects)
          .build()
      }

      // withAudioAndVideoFrom forces an audio track for the whole sequence, so Media3 fills
      // clips that have no sound with generated silence instead of failing the export.
      val sequence = if (keepAudio) {
        EditedMediaItemSequence.withAudioAndVideoFrom(items)
      } else {
        EditedMediaItemSequence.withVideoFrom(items)
      }

      val composition = Composition.Builder(sequence)
        // H.264 output is SDR; tone-map any HDR clips so they match the rest.
        .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
        .build()
      val t = Transformer.Builder(context)
        .setVideoMimeType(MimeTypes.VIDEO_H264)
        .setAudioMimeType(MimeTypes.AUDIO_AAC)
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
          promise.reject("ERR_CANCELLED", "Merge cancelled", null)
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
        promise.reject("ERR_MERGE", e.message ?: "Could not start merging", e)
      }
    }
  }

  private fun describeError(e: ExportException): String =
    when (e.errorCode) {
      ExportException.ERROR_CODE_IO_FILE_NOT_FOUND ->
        "One of the videos could not be opened. It may have been moved or deleted."
      ExportException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED,
      ExportException.ERROR_CODE_DECODER_INIT_FAILED ->
        "One of the videos uses a format this phone can't decode."
      ExportException.ERROR_CODE_ENCODING_FORMAT_UNSUPPORTED,
      ExportException.ERROR_CODE_ENCODER_INIT_FAILED ->
        "This phone can't encode video at that size. Try a smaller output resolution."
      else -> e.message ?: "Could not merge these videos"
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
