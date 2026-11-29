package expo.modules.audioextract

import android.content.Context
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import android.os.Bundle
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

private class ExtractionCancelledException : RuntimeException("Extraction cancelled")

class AudioExtractModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val executor = Executors.newCachedThreadPool()
  private val cancelledJobs = ConcurrentHashMap.newKeySet<String>()

  override fun definition() = ModuleDefinition {
    Name("AudioExtract")

    Events("onProgress")

    AsyncFunction("extractAsync") {
      inputUri: String,
      outputUri: String,
      format: String,
      jobId: String,
      promise: Promise ->
      cancelledJobs.remove(jobId)
      executor.execute {
        val outFile = resolveOutputFile(outputUri)
        try {
          val result = extract(inputUri, outFile, format, jobId)
          promise.resolve(result)
        } catch (e: ExtractionCancelledException) {
          outFile.delete()
          promise.reject("ERR_CANCELLED", e.message ?: "Cancelled", e)
        } catch (e: Throwable) {
          outFile.delete()
          promise.reject("ERR_EXTRACT", e.message ?: "Could not extract audio", e)
        } finally {
          cancelledJobs.remove(jobId)
        }
      }
    }

    Function("cancel") { jobId: String ->
      cancelledJobs.add(jobId)
    }

    OnDestroy {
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

  private fun setDataSource(extractor: MediaExtractor, inputUri: String) {
    val parsed = Uri.parse(inputUri)
    if (parsed.scheme == "content" || parsed.scheme == "file") {
      extractor.setDataSource(context, parsed, null)
    } else {
      extractor.setDataSource(inputUri)
    }
  }

  private fun checkCancelled(jobId: String) {
    if (cancelledJobs.contains(jobId) || Thread.currentThread().isInterrupted) {
      throw ExtractionCancelledException()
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

  private fun extract(
    inputUri: String,
    outFile: File,
    format: String,
    jobId: String
  ): Map<String, Any> {
    val extractor = MediaExtractor()
    try {
      setDataSource(extractor, inputUri)

      var audioTrack = -1
      var trackFormat: MediaFormat? = null
      for (i in 0 until extractor.trackCount) {
        val fmt = extractor.getTrackFormat(i)
        val mime = fmt.getString(MediaFormat.KEY_MIME)
        if (mime != null && mime.startsWith("audio/")) {
          audioTrack = i
          trackFormat = fmt
          break
        }
      }

      if (audioTrack < 0 || trackFormat == null) {
        throw IllegalStateException("This video has no audio track.")
      }

      extractor.selectTrack(audioTrack)
      val mime = trackFormat.getString(MediaFormat.KEY_MIME) ?: ""
      val durationUs =
        if (trackFormat.containsKey(MediaFormat.KEY_DURATION)) {
          trackFormat.getLong(MediaFormat.KEY_DURATION)
        } else {
          0L
        }

      val method =
        when {
          format == "wav" -> {
            decodeToWav(extractor, trackFormat, mime, outFile, durationUs, jobId)
            "transcode"
          }
          mime == MediaFormat.MIMETYPE_AUDIO_AAC -> {
            copyAacToM4a(extractor, trackFormat, outFile, durationUs, jobId)
            "copy"
          }
          else -> {
            transcodeToM4a(extractor, trackFormat, mime, outFile, durationUs, jobId)
            "transcode"
          }
        }

      emitProgress(jobId, 1.0)
      return mapOf(
        "uri" to Uri.fromFile(outFile).toString(),
        "size" to outFile.length(),
        "durationMs" to (durationUs / 1000L).toDouble(),
        "format" to format,
        "method" to method
      )
    } finally {
      extractor.release()
    }
  }

  private fun copyAacToM4a(
    extractor: MediaExtractor,
    trackFormat: MediaFormat,
    outFile: File,
    durationUs: Long,
    jobId: String
  ) {
    val maxInputSize =
      if (trackFormat.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) {
        maxOf(trackFormat.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE), 256 * 1024)
      } else {
        256 * 1024
      }
    val buffer = ByteBuffer.allocateDirect(maxInputSize)
    val bufferInfo = MediaCodec.BufferInfo()
    var muxer: MediaMuxer? = null
    var muxerStarted = false

    try {
      muxer = MediaMuxer(outFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
      val muxerTrack = muxer.addTrack(trackFormat)
      muxer.start()
      muxerStarted = true

      var lastEmitMs = 0L
      while (true) {
        checkCancelled(jobId)
        val size = extractor.readSampleData(buffer, 0)
        if (size < 0) break

        bufferInfo.offset = 0
        bufferInfo.size = size
        bufferInfo.presentationTimeUs = extractor.sampleTime
        bufferInfo.flags = extractor.sampleFlags
        muxer.writeSampleData(muxerTrack, buffer, bufferInfo)

        if (durationUs > 0) {
          val now = System.currentTimeMillis()
          if (now - lastEmitMs >= 60L) {
            emitProgress(jobId, bufferInfo.presentationTimeUs.toDouble() / durationUs.toDouble())
            lastEmitMs = now
          }
        }
        extractor.advance()
      }
    } finally {
      if (muxer != null) {
        if (muxerStarted) {
          try {
            muxer.stop()
          } catch (_: Throwable) {}
        }
        try {
          muxer.release()
        } catch (_: Throwable) {}
      }
    }
  }

  private fun transcodeToM4a(
    extractor: MediaExtractor,
    trackFormat: MediaFormat,
    mime: String,
    outFile: File,
    durationUs: Long,
    jobId: String
  ) {
    var decoder: MediaCodec? = null
    var encoder: MediaCodec? = null
    var muxer: MediaMuxer? = null
    var muxerTrack = -1
    var muxerStarted = false

    try {
      decoder = MediaCodec.createDecoderByType(mime)
      decoder.configure(trackFormat, null, null, 0)
      decoder.start()

      val fallbackSampleRate =
        if (trackFormat.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
          trackFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        } else {
          44100
        }
      val fallbackChannels =
        if (trackFormat.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
          trackFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        } else {
          2
        }

      muxer = MediaMuxer(outFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)

      val decInfo = MediaCodec.BufferInfo()
      val encInfo = MediaCodec.BufferInfo()
      var extractorDone = false
      var decoderDone = false
      var encoderDone = false
      var encoderEosQueued = false
      var lastEmitMs = 0L

      fun ensureEncoder(pcmFormat: MediaFormat): MediaCodec {
        encoder?.let { return it }
        val sampleRate =
          if (pcmFormat.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
            pcmFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
          } else {
            fallbackSampleRate
          }
        val channels =
          if (pcmFormat.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
            pcmFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
          } else {
            fallbackChannels
          }
        val encFmt =
          MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, sampleRate, channels).apply {
            setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
            setInteger(MediaFormat.KEY_BIT_RATE, 192_000)
            setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 64 * 1024)
          }
        val enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
        enc.configure(encFmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
        enc.start()
        encoder = enc
        return enc
      }

      fun drainEncoder(enc: MediaCodec) {
        while (true) {
          val outIdx = enc.dequeueOutputBuffer(encInfo, 0)
          when {
            outIdx == MediaCodec.INFO_TRY_AGAIN_LATER -> break
            outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
              if (!muxerStarted) {
                muxerTrack = muxer!!.addTrack(enc.outputFormat)
                muxer!!.start()
                muxerStarted = true
              }
            }
            outIdx >= 0 -> {
              val outBuf = enc.getOutputBuffer(outIdx)
              val isConfig = (encInfo.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0
              if (outBuf != null && encInfo.size > 0 && !isConfig && muxerStarted) {
                outBuf.position(encInfo.offset)
                outBuf.limit(encInfo.offset + encInfo.size)
                muxer!!.writeSampleData(muxerTrack, outBuf, encInfo)
              }
              val eos = (encInfo.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0
              enc.releaseOutputBuffer(outIdx, false)
              if (eos) {
                encoderDone = true
                break
              }
            }
          }
        }
      }

      fun feedEncoder(enc: MediaCodec, pcmBuf: ByteBuffer, ptsUs: Long) {
        var remaining = pcmBuf.remaining()
        while (remaining > 0) {
          checkCancelled(jobId)
          val inIdx = enc.dequeueInputBuffer(10_000)
          if (inIdx < 0) {
            drainEncoder(enc)
            continue
          }
          val inBuf = enc.getInputBuffer(inIdx) ?: continue
          inBuf.clear()
          val toCopy = minOf(remaining, inBuf.remaining())
          val oldLimit = pcmBuf.limit()
          pcmBuf.limit(pcmBuf.position() + toCopy)
          inBuf.put(pcmBuf)
          pcmBuf.limit(oldLimit)
          enc.queueInputBuffer(inIdx, 0, toCopy, ptsUs, 0)
          remaining -= toCopy
          drainEncoder(enc)
        }
      }

      while (!encoderDone) {
        checkCancelled(jobId)

        if (!extractorDone) {
          val inIdx = decoder.dequeueInputBuffer(10_000)
          if (inIdx >= 0) {
            val inBuf = decoder.getInputBuffer(inIdx)!!
            val sampleSize = extractor.readSampleData(inBuf, 0)
            if (sampleSize < 0) {
              decoder.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              extractorDone = true
            } else {
              val sampleTime = extractor.sampleTime
              decoder.queueInputBuffer(inIdx, 0, sampleSize, sampleTime, extractor.sampleFlags)
              extractor.advance()
              if (durationUs > 0) {
                val now = System.currentTimeMillis()
                if (now - lastEmitMs >= 60L) {
                  emitProgress(jobId, sampleTime.toDouble() / durationUs.toDouble())
                  lastEmitMs = now
                }
              }
            }
          }
        }

        if (!decoderDone) {
          val outIdx = decoder.dequeueOutputBuffer(decInfo, 10_000)
          when {
            outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
              ensureEncoder(decoder.outputFormat)
            }
            outIdx >= 0 -> {
              val outBuf = decoder.getOutputBuffer(outIdx)
              if (outBuf != null && decInfo.size > 0) {
                val enc = ensureEncoder(decoder.outputFormat)
                outBuf.position(decInfo.offset)
                outBuf.limit(decInfo.offset + decInfo.size)
                feedEncoder(enc, outBuf, decInfo.presentationTimeUs)
              }
              val eos = (decInfo.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0
              decoder.releaseOutputBuffer(outIdx, false)
              if (eos) {
                decoderDone = true
              }
            }
          }
        } else {
          val enc = encoder
          if (enc == null) {
            throw IllegalStateException("Could not decode audio stream.")
          }
          if (!encoderEosQueued) {
            val inIdx = enc.dequeueInputBuffer(10_000)
            if (inIdx >= 0) {
              enc.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              encoderEosQueued = true
            }
          }
          drainEncoder(enc)
        }
      }
    } finally {
      try {
        decoder?.stop()
      } catch (_: Throwable) {}
      try {
        decoder?.release()
      } catch (_: Throwable) {}
      try {
        encoder?.stop()
      } catch (_: Throwable) {}
      try {
        encoder?.release()
      } catch (_: Throwable) {}
      if (muxer != null) {
        if (muxerStarted) {
          try {
            muxer.stop()
          } catch (_: Throwable) {}
        }
        try {
          muxer.release()
        } catch (_: Throwable) {}
      }
    }
  }

  private fun decodeToWav(
    extractor: MediaExtractor,
    trackFormat: MediaFormat,
    mime: String,
    outFile: File,
    durationUs: Long,
    jobId: String
  ) {
    var decoder: MediaCodec? = null
    var raf: RandomAccessFile? = null

    try {
      var sampleRate =
        if (trackFormat.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
          trackFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        } else {
          44100
        }
      var channels =
        if (trackFormat.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
          trackFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        } else {
          2
        }

      raf = RandomAccessFile(outFile, "rw")
      raf.write(ByteArray(44))

      decoder = MediaCodec.createDecoderByType(mime)
      decoder.configure(trackFormat, null, null, 0)
      decoder.start()

      val info = MediaCodec.BufferInfo()
      var extractorDone = false
      var decoderDone = false
      var totalPcmBytes = 0L
      var lastEmitMs = 0L
      var scratch = ByteArray(0)

      while (!decoderDone) {
        checkCancelled(jobId)

        if (!extractorDone) {
          val inIdx = decoder.dequeueInputBuffer(10_000)
          if (inIdx >= 0) {
            val inBuf = decoder.getInputBuffer(inIdx)!!
            val sampleSize = extractor.readSampleData(inBuf, 0)
            if (sampleSize < 0) {
              decoder.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              extractorDone = true
            } else {
              val sampleTime = extractor.sampleTime
              decoder.queueInputBuffer(inIdx, 0, sampleSize, sampleTime, extractor.sampleFlags)
              extractor.advance()
              if (durationUs > 0) {
                val now = System.currentTimeMillis()
                if (now - lastEmitMs >= 60L) {
                  emitProgress(jobId, sampleTime.toDouble() / durationUs.toDouble())
                  lastEmitMs = now
                }
              }
            }
          }
        }

        val outIdx = decoder.dequeueOutputBuffer(info, 10_000)
        when {
          outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
            val fmt = decoder.outputFormat
            if (fmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
              sampleRate = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            }
            if (fmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
              channels = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            }
          }
          outIdx >= 0 -> {
            val outBuf = decoder.getOutputBuffer(outIdx)
            if (outBuf != null && info.size > 0) {
              outBuf.position(info.offset)
              outBuf.limit(info.offset + info.size)
              if (scratch.size < info.size) {
                scratch = ByteArray(info.size)
              }
              outBuf.get(scratch, 0, info.size)
              raf.write(scratch, 0, info.size)
              totalPcmBytes += info.size
            }
            val eos = (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0
            decoder.releaseOutputBuffer(outIdx, false)
            if (eos) {
              decoderDone = true
            }
          }
        }
      }

      writeWavHeader(raf, totalPcmBytes, sampleRate, channels)
    } finally {
      try {
        raf?.close()
      } catch (_: Throwable) {}
      try {
        decoder?.stop()
      } catch (_: Throwable) {}
      try {
        decoder?.release()
      } catch (_: Throwable) {}
    }
  }

  private fun writeWavHeader(
    raf: RandomAccessFile,
    pcmBytes: Long,
    sampleRate: Int,
    channels: Int
  ) {
    val bitsPerSample = 16
    val byteRate = sampleRate * channels * (bitsPerSample / 8)
    val blockAlign = channels * (bitsPerSample / 8)
    val chunkSize = (36L + pcmBytes).coerceAtMost(UInt.MAX_VALUE.toLong()).toInt()
    val dataSize = pcmBytes.coerceAtMost(UInt.MAX_VALUE.toLong()).toInt()

    val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
    header.put("RIFF".toByteArray(Charsets.US_ASCII))
    header.putInt(chunkSize)
    header.put("WAVE".toByteArray(Charsets.US_ASCII))
    header.put("fmt ".toByteArray(Charsets.US_ASCII))
    header.putInt(16)
    header.putShort(1.toShort()) // PCM
    header.putShort(channels.toShort())
    header.putInt(sampleRate)
    header.putInt(byteRate)
    header.putShort(blockAlign.toShort())
    header.putShort(bitsPerSample.toShort())
    header.put("data".toByteArray(Charsets.US_ASCII))
    header.putInt(dataSize)

    raf.seek(0L)
    raf.write(header.array())
  }
}
