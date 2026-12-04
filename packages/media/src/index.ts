/**
 * Most of this package is imported by subpath, one module per feature, because the
 * features reuse names (`toLocalPath`, `buildProbeArgs`, `Bitrate`, `Size`, ...):
 *
 *   @everything/media/ffmpeg/audio-convert   @everything/media/image/presets
 *   @everything/media/ffmpeg/video-crop      @everything/media/image/collage
 *   ...
 *
 * The root only exposes the generic FFmpeg helpers that every FFmpeg feature shares.
 */
export { toLocalPath } from './ffmpeg/local-path';
export { lastLogLine } from './ffmpeg/log';
