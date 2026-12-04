import AVFoundation
import ExpoModulesCore
import UIKit

public class VideoTrimModule: Module {
  private var activeSessions: [String: AVAssetExportSession] = [:]
  private var cancelledJobs = Set<String>()
  private let lock = NSLock()

  public func definition() -> ModuleDefinition {
    Name("VideoTrim")

    Events("onProgress")

    AsyncFunction("getThumbnailsAsync") {
      (inputUri: String, count: Int, maxWidth: Int, promise: Promise) in
      guard let inputURL = resolveURL(inputUri) else {
        promise.reject("ERR_INVALID_URI", "Invalid input video URI.")
        return
      }

      Task.detached(priority: .userInitiated) {
        do {
          let uris = try await self.extractThumbnails(
            inputURL: inputURL,
            count: max(1, min(24, count)),
            maxWidth: max(48, min(480, maxWidth))
          )
          promise.resolve(uris)
        } catch {
          promise.reject("ERR_THUMBS", error.localizedDescription)
        }
      }
    }

    AsyncFunction("trimAsync") {
      (
        inputUri: String,
        outputUri: String,
        startMs: Double,
        endMs: Double,
        includeAudio: Bool,
        jobId: String,
        promise: Promise
      ) in
      lock.lock()
      cancelledJobs.remove(jobId)
      lock.unlock()

      guard endMs > startMs else {
        promise.reject("ERR_RANGE", "End time must be after start time.")
        return
      }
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
          let result = try await self.trim(
            inputURL: inputURL,
            outputURL: outputURL,
            startMs: startMs,
            endMs: endMs,
            includeAudio: includeAudio,
            jobId: jobId
          )
          promise.resolve(result)
        } catch is CancellationError {
          try? FileManager.default.removeItem(at: outputURL)
          promise.reject("ERR_CANCELLED", "Trim cancelled")
        } catch {
          try? FileManager.default.removeItem(at: outputURL)
          promise.reject("ERR_TRIM", error.localizedDescription)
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

  private func extractThumbnails(inputURL: URL, count: Int, maxWidth: Int) async throws -> [String] {
    let asset = AVURLAsset(url: inputURL)
    let duration = try await asset.load(.duration)
    let durationSec = max(0.1, CMTimeGetSeconds(duration))

    let generator = AVAssetImageGenerator(asset: asset)
    generator.appliesPreferredTrackTransform = true
    generator.maximumSize = CGSize(width: CGFloat(maxWidth), height: CGFloat(maxWidth))
    generator.requestedTimeToleranceBefore = .positiveInfinity
    generator.requestedTimeToleranceAfter = .positiveInfinity

    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(
      "vtrim-thumbs-\(Int(Date().timeIntervalSince1970 * 1000))"
    )
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)

    var uris: [String] = []
    for i in 0..<count {
      let sec = ((Double(i) + 0.5) * durationSec) / Double(count)
      let time = CMTime(seconds: sec, preferredTimescale: 600)
      if let cgImage = try? generator.copyCGImage(at: time, actualTime: nil) {
        let image = UIImage(cgImage: cgImage)
        if let data = image.jpegData(compressionQuality: 0.7) {
          let fileURL = dir.appendingPathComponent("frame-\(i).jpg")
          try data.write(to: fileURL)
          uris.append(fileURL.absoluteString)
        }
      }
    }
    return uris
  }

  private func trim(
    inputURL: URL,
    outputURL: URL,
    startMs: Double,
    endMs: Double,
    includeAudio: Bool,
    jobId: String
  ) async throws -> [String: Any] {
    let asset = AVURLAsset(url: inputURL)
    let timeRange = CMTimeRange(
      start: CMTime(seconds: startMs / 1000.0, preferredTimescale: 600),
      end: CMTime(seconds: endMs / 1000.0, preferredTimescale: 600)
    )

    let exportAsset: AVAsset
    if includeAudio {
      exportAsset = asset
    } else {
      let composition = AVMutableComposition()
      let videoTracks = try await asset.loadTracks(withMediaType: .video)
      guard let videoTrack = videoTracks.first,
            let compTrack = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else {
        throw NSError(domain: "VideoTrim", code: 1, userInfo: [NSLocalizedDescriptionKey: "No video track found."])
      }
      try compTrack.insertTimeRange(timeRange, of: videoTrack, at: .zero)
      compTrack.preferredTransform = try await videoTrack.load(.preferredTransform)
      exportAsset = composition
    }

    guard let session = AVAssetExportSession(asset: exportAsset, presetName: AVAssetExportPresetHighestQuality) else {
      throw NSError(domain: "VideoTrim", code: 2, userInfo: [NSLocalizedDescriptionKey: "Could not start video trim."])
    }
    session.outputURL = outputURL
    session.outputFileType = .mp4
    if includeAudio {
      session.timeRange = timeRange
    }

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
        try? await Task.sleep(nanoseconds: 100_000_000)
      }
    }

    await session.export()
    progressTask.cancel()

    if session.status == .cancelled || isCancelled(jobId) {
      throw CancellationError()
    }
    if session.status != .completed {
      throw session.error ?? NSError(domain: "VideoTrim", code: 3, userInfo: [NSLocalizedDescriptionKey: "Video trim failed."])
    }

    sendEvent("onProgress", ["jobId": jobId, "progress": 1.0])
    let attrs = try FileManager.default.attributesOfItem(atPath: outputURL.path)
    let size = (attrs[.size] as? NSNumber)?.int64Value ?? 0

    return [
      "uri": outputURL.absoluteString,
      "size": size,
      "durationMs": endMs - startMs
    ]
  }
}
