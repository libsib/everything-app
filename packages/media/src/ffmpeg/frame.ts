/**
 * Pure FFmpeg argument building for Grab video frame. The app uses expo-video-thumbnails;
 * the website runs this with ffmpeg.wasm.
 */

export type FrameFormat = 'jpeg' | 'png';

export const FRAME_FORMATS: Record<FrameFormat, { ext: string; mime: string; label: string }> = {
  jpeg: { ext: '.jpg', mime: 'image/jpeg', label: 'JPEG' },
  png: { ext: '.png', mime: 'image/png', label: 'PNG' },
};

/** `clip` at 1234.4 ms -> `clip-frame-1234ms.jpg` (the app's naming). */
export function frameName(baseName: string, timeMs: number, format: FrameFormat): string {
  const ms = Math.max(0, Math.round(timeMs));
  return `${baseName || 'video'}-frame-${ms}ms${FRAME_FORMATS[format].ext}`;
}

/**
 * One full-size frame at `timeSec`. `-ss` before `-i` seeks fast and, because the frame is
 * decoded, still lands on the requested time. Autorotation keeps it upright.
 */
export function buildFrameArgs(
  inputPath: string,
  outputPath: string,
  timeSec: number,
  format: FrameFormat,
): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-ss',
    Math.max(0, timeSec).toFixed(3),
    '-i',
    inputPath,
    '-map',
    '0:v:0',
    '-frames:v',
    '1',
    '-map_metadata',
    '-1',
    // JPEG at near-best quality (2 on mjpeg's 2–31 scale, full-range chroma); PNG is lossless.
    ...(format === 'jpeg'
      ? ['-c:v', 'mjpeg', '-q:v', '2', '-pix_fmt', 'yuvj444p']
      : ['-c:v', 'png']),
    '-update',
    '1',
    outputPath,
  ];
}
