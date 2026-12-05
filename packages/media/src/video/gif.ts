export const LENGTHS = [
  { value: '2', label: '2s' },
  { value: '3', label: '3s' },
  { value: '5', label: '5s' },
  { value: '8', label: '8s' },
] as const;

export const WIDTHS = [
  { value: '320', label: 'Small', hint: '320px' },
  { value: '480', label: 'Medium', hint: '480px' },
  { value: '640', label: 'Large', hint: '640px' },
] as const;

export const FPS = [
  { value: '10', label: '10 fps', hint: 'Smaller' },
  { value: '15', label: '15 fps', hint: 'Smoother' },
] as const;

export type LengthValue = (typeof LENGTHS)[number]['value'];
export type WidthValue = (typeof WIDTHS)[number]['value'];
export type FpsValue = (typeof FPS)[number]['value'];

/**
 * Very rough GIF size guess: palette GIFs of real footage land around
 * 0.08–0.15 bytes per pixel per frame. Only used for a "~X MB" hint.
 */
export function estimateGifBytes(width: number, height: number, fps: number, sec: number): number {
  return Math.round(width * height * fps * sec * 0.12);
}

export type GifOptions = {
  startSec: number;
  durationSec: number;
  /** Output width in px; height keeps the aspect ratio. */
  width: number;
  fps: number;
};

const clampInt = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

/**
 * Two passes in one filter graph: palettegen builds a 256-colour palette for this clip and
 * paletteuse maps frames onto it, which looks far better than GIF's default palette.
 * Same filter and limits as the app's native module (VideoGifModule.kt).
 */
export function gifFilter(width: number, fps: number): string {
  return (
    `fps=${clampInt(fps, 1, 30)},scale=${clampInt(width, 64, 1080)}:-2:flags=lanczos,` +
    'split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4'
  );
}

/** Same command as the app's native module, as a pure argument list (used by the website). */
export function buildGifArgs(inputPath: string, outputPath: string, o: GifOptions): string[] {
  if (!(o.durationSec > 0)) throw new Error('Pick a longer clip.');
  return [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-ss',
    Math.max(0, o.startSec).toFixed(3),
    '-t',
    o.durationSec.toFixed(3),
    '-i',
    inputPath,
    '-an',
    '-vf',
    gifFilter(o.width, o.fps),
    '-loop',
    '0',
    outputPath,
  ];
}
