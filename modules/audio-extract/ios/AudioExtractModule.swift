import AVFoundation
import ExpoModulesCore

public class AudioExtractModule: Module {
  private var activeSessions: [String: AVAssetExportSession] = [:]
  private var cancelledJobs = Set<String>()
  private let lock = NSLock()

  public func definition() -> ModuleDefinition {
    Name("AudioExtract")

    Events("onProgress")

    AsyncFunction("extractAsync") {
      (inputUri: String, outputUri: String, format: String, jobId: String, promise: Promise) in
      lock.lock()
      cancelledJobs.remove(jobId)
      lock.unlock()

      guard let inputURL = resolveURL(inputUri), let outputURL = resolveURL(outputUri) else {
        promise.reject("ERR_INVALID_URI", "Invalid input or output path.")
        return
      }

      try? FileManager.default.createDirectory(
        at: outputURL.deletingLastPathComponent(),
        withIntermediateDirectories: true
      )
      try? FileManager.default.removeItem(at: outputURL)

      Task.detached(priority: .userInitiated) {
        do {
          let result = try await self.extract(
            inputURL: inputURL,
            outputURL: outputURL,
            format: format,
            jobId: jobId
          )
          promise.resolve(result)
        } catch is CancellationError {
          try? FileManager.default.removeItem(at: outputURL)
          promise.reject("ERR_CANCELLED", "Extraction cancelled")
        } catch {
          try? FileManager.default.removeItem(at: outputURL)
          promise.reject("ERR_EXTRACT", error.localizedDescription)
        }
      }
    }

    Function("cancel") { (jobId: String) in
      self.lock.lock()
      self.cancelledJobs.insert(jobId)
      let session = self.activeSessions[jobId]
      self.lock.unlock()
      session?.cancelExport()
    }
  }

  private func resolveURL(_ uri: String) -> URL? {
    if uri.hasPrefix("file://") {
      return URL(string: uri)
    }
    return URL(fileURLWithPath: uri)
  }

  private func isCancelled(_ jobId: String) -> Bool {
    lock.lock()
    defer { lock.unlock() }
    return cancelledJobs.contains(jobId)
  }

  private func extract(
    inputURL: URL,
    outputURL: URL,
    format: String,
    jobId: String
  ) async throws -> [String: Any] {
    let asset = AVURLAsset(url: inputURL)
    let audioTracks = try await asset.loadTracks(withMediaType: .audio)
    guard let track = audioTracks.first else {
      throw NSError(
        domain: "AudioExtract",
        code: 1,
        userInfo: [NSLocalizedDescriptionKey: "This video has no audio track."]
      )
    }

    let duration = try await asset.load(.duration)
    let durationMs = max(0, CMTimeGetSeconds(duration) * 1000)

    if format == "wav" {
      try await exportWav(asset: asset, track: track, outputURL: outputURL, durationSeconds: CMTimeGetSeconds(duration), jobId: jobId)
    } else {
      try await exportM4a(asset: asset, outputURL: outputURL, jobId: jobId)
    }

    sendEvent("onProgress", ["jobId": jobId, "progress": 1.0])
    let attrs = try FileManager.default.attributesOfItem(atPath: outputURL.path)
    let size = (attrs[.size] as? NSNumber)?.int64Value ?? 0

    return [
      "uri": outputURL.absoluteString,
      "size": size,
      "durationMs": durationMs,
      "format": format,
      "method": format == "wav" ? "transcode" : "copy"
    ]
  }

  private func exportM4a(asset: AVURLAsset, outputURL: URL, jobId: String) async throws {
    guard let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetAppleM4A) else {
      throw NSError(
        domain: "AudioExtract",
        code: 2,
        userInfo: [NSLocalizedDescriptionKey: "Could not start audio export."]
      )
    }
    session.outputURL = outputURL
    session.outputFileType = .m4a

    lock.lock()
    activeSessions[jobId] = session
    let alreadyCancelled = cancelledJobs.contains(jobId)
    lock.unlock()

    defer {
      lock.lock()
      activeSessions.removeValue(forKey: jobId)
      cancelledJobs.remove(jobId)
      lock.unlock()
    }

    if alreadyCancelled {
      throw CancellationError()
    }

    let progressTask = Task.detached {
      while !Task.isCancelled && session.status == .exporting {
        self.sendEvent("onProgress", ["jobId": jobId, "progress": Double(session.progress)])
        try? await Task.sleep(nanoseconds: 80_000_000)
      }
    }

    await session.export()
    progressTask.cancel()

    if session.status == .cancelled || isCancelled(jobId) {
      throw CancellationError()
    }
    if session.status != .completed {
      throw session.error ?? NSError(
        domain: "AudioExtract",
        code: 3,
        userInfo: [NSLocalizedDescriptionKey: "Audio export failed."]
      )
    }
  }

  private func exportWav(
    asset: AVURLAsset,
    track: AVAssetTrack,
    outputURL: URL,
    durationSeconds: Double,
    jobId: String
  ) async throws {
    let reader = try AVAssetReader(asset: asset)
    let outputSettings: [String: Any] = [
      AVFormatIDKey: kAudioFormatLinearPCM,
      AVLinearPCMBitDepthKey: 16,
      AVLinearPCMIsFloatKey: false,
      AVLinearPCMIsBigEndianKey: false,
      AVLinearPCMIsNonInterleaved: false
    ]
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: outputSettings)
    reader.add(output)

    guard reader.startReading() else {
      throw reader.error ?? NSError(
        domain: "AudioExtract",
        code: 4,
        userInfo: [NSLocalizedDescriptionKey: "Could not read audio track."]
      )
    }

    FileManager.default.createFile(atPath: outputURL.path, contents: Data(count: 44))
    let handle = try FileHandle(forWritingTo: outputURL)
    defer {
      try? handle.close()
      lock.lock()
      cancelledJobs.remove(jobId)
      lock.unlock()
    }
    try handle.seek(toOffset: 44)

    var totalBytes: UInt32 = 0
    var sampleRate: UInt32 = 44100
    var channels: UInt16 = 2

    while let sampleBuffer = output.copyNextSampleBuffer() {
      if isCancelled(jobId) {
        reader.cancelReading()
        throw CancellationError()
      }

      if let fmtDesc = CMSampleBufferGetFormatDescription(sampleBuffer),
         let asbd = CMAudioFormatDescriptionGetStreamBasicDescription(fmtDesc)?.pointee {
        sampleRate = UInt32(asbd.mSampleRate)
        channels = UInt16(asbd.mChannelsPerFrame)
      }

      if let blockBuffer = CMSampleBufferGetDataBuffer(sampleBuffer) {
        let length = CMBlockBufferGetDataLength(blockBuffer)
        var data = Data(count: length)
        _ = data.withUnsafeMutableBytes { ptr in
          CMBlockBufferCopyDataBytes(blockBuffer, atOffset: 0, dataLength: length, destination: ptr.baseAddress!)
        }
        try handle.write(contentsOf: data)
        totalBytes &+= UInt32(length)
      }

      if durationSeconds > 0 {
        let pts = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sampleBuffer))
        sendEvent("onProgress", ["jobId": jobId, "progress": min(1.0, max(0.0, pts / durationSeconds))])
      }
    }

    if reader.status == .failed {
      throw reader.error ?? NSError(
        domain: "AudioExtract",
        code: 5,
        userInfo: [NSLocalizedDescriptionKey: "Audio decode failed."]
      )
    }

    var header = Data()
    func appendU32(_ v: UInt32) {
      var le = v.littleEndian
      header.append(Data(bytes: &le, count: 4))
    }
    func appendU16(_ v: UInt16) {
      var le = v.littleEndian
      header.append(Data(bytes: &le, count: 2))
    }
    let byteRate = sampleRate * UInt32(channels) * 2
    let blockAlign = channels * 2
    header.append("RIFF".data(using: .ascii)!)
    appendU32(36 &+ totalBytes)
    header.append("WAVE".data(using: .ascii)!)
    header.append("fmt ".data(using: .ascii)!)
    appendU32(16)
    appendU16(1)
    appendU16(channels)
    appendU32(sampleRate)
    appendU32(byteRate)
    appendU16(blockAlign)
    appendU16(16)
    header.append("data".data(using: .ascii)!)
    appendU32(totalBytes)

    try handle.seek(toOffset: 0)
    try handle.write(contentsOf: header)
  }
}
