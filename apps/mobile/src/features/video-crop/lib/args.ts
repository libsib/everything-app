/**
 * Pure dimension math and FFmpeg argument building for Crop & rotate video
 * (no native imports — checked by `lib/__tests__/args.check.ts`).
 *
 * Pipeline, in order:
 *   1. FFmpeg autorotates the decoded frames using the source's rotation metadata, so every
 *      size here starts from the *displayed* (upright) size.
 *   2. The user's rotation (transpose) and flips.
 *   3. The aspect step: centre/edge crop, or fit inside a padded canvas (colour or blurred copy).
 *   4. Scale so the short side is at most `maxShortSide`. Every dimension and offset is even.
 */

export type Size = { width: number; height: number };
export type Rect = { x: number; y: number; width: number; height: number };

export type AspectPreset = 'original' | '9:16' | '1:1' | '4:5' | '16:9';
export type FitMode = 'crop' | 'pad';
export type PadBackground = 'blur' | 'black' | 'white';
export type CropPosition = 'start' | 'center' | 'end';
/** Clockwise degrees. */
export type Rotation = 0 | 90 | 180 | 270;
export type MaxShortSide = 1080 | 720;

export const ASPECT_PRESETS = [
  { value: 'original', label: 'Original', hint: 'As is' },
  { value: '9:16', label: '9:16', hint: 'Reels' },
  { value: '1:1', label: '1:1', hint: 'Square' },
  { value: '4:5', label: '4:5', hint: 'Feed' },
  { value: '16:9', label: '16:9', hint: 'Wide' },
] as const satisfies readonly { value: AspectPreset; label: string; hint: string }[];

export const ASPECT_RATIOS: Record<Exclude<AspectPreset, 'original'>, readonly [number, number]> = {
  '9:16': [9, 16],
  '1:1': [1, 1],
  '4:5': [4, 5],
  '16:9': [16, 9],
};

export const ROTATIONS: readonly Rotation[] = [0, 90, 180, 270];

export type CropOptions = {
  aspect: AspectPreset;
  fit: FitMode;
  background: PadBackground;
  position: CropPosition;
  rotation: Rotation;
  flipH: boolean;
  flipV: boolean;
  maxShortSide: MaxShortSide;
};

export const DEFAULT_OPTIONS: CropOptions = {
  aspect: '9:16',
  fit: 'crop',
  background: 'blur',
  position: 'center',
  rotation: 0,
  flipH: false,
  flipV: false,
  maxShortSide: 1080,
};

export type CropPlan = {
  kind: 'crop';
  /** Frame size after autorotation + the user's rotation. */
  source: Size;
  /** Region of `source` that is kept. */
  crop: Rect;
  output: Size;
};

export type PadPlan = {
  kind: 'pad';
  source: Size;
  output: Size;
  /** Where the (scaled) source sits inside the output canvas. */
  video: Rect;
};

export type FramePlan = CropPlan | PadPlan;

/** Largest even integer <= n (minimum 2). */
export const floorEven = (n: number) => Math.max(2, Math.floor(n / 2) * 2);
/** Nearest even integer (minimum 2). */
export const roundEven = (n: number) => Math.max(2, Math.round(n / 2) * 2);
/** Even offset, may be 0. */
const evenOffset = (n: number) => Math.max(0, Math.floor(n / 2) * 2);

export const isQuarterTurn = (r: Rotation) => r === 90 || r === 270;

export function rotatedSize(size: Size, rotation: Rotation): Size {
  return isQuarterTurn(rotation) ? { width: size.height, height: size.width } : size;
}

function assertSize(size: Size) {
  if (
    !Number.isFinite(size.width) ||
    !Number.isFinite(size.height) ||
    size.width < 2 ||
    size.height < 2
  ) {
    throw new Error(`Invalid video size ${size.width}×${size.height}`);
  }
}

/** Target ratio as [w, h] — the rotated source's own ratio for "Original". */
function ratioFor(aspect: AspectPreset, source: Size): readonly [number, number] {
  return aspect === 'original' ? [source.width, source.height] : ASPECT_RATIOS[aspect];
}

/**
 * Output size for a frame of `size` that must have ratio `ratio`, with the short side capped.
 * Never upscales; the long side is derived from the exact ratio so presets come out as
 * e.g. 1080×1920 rather than 1080×1918.
 */
function cappedSize(size: Size, ratio: readonly [number, number], maxShortSide: number): Size {
  const [rw, rh] = ratio;
  const landscape = rw >= rh;
  const short = Math.min(size.width, size.height);
  const outShort = floorEven(Math.min(short, maxShortSide));
  const outLong = roundEven((outShort * Math.max(rw, rh)) / Math.min(rw, rh));
  return landscape ? { width: outLong, height: outShort } : { width: outShort, height: outLong };
}

const POSITION_FACTOR: Record<CropPosition, number> = { start: 0, center: 0.5, end: 1 };

/** Computes the crop window / padded canvas for a video whose upright size is `display`. */
export function planFrame(display: Size, o: CropOptions): FramePlan {
  assertSize(display);
  const source = rotatedSize(display, o.rotation);
  const [rw, rh] = ratioFor(o.aspect, source);
  const sourceIsWider = source.width * rh > source.height * rw;

  if (o.aspect === 'original' || o.fit === 'crop') {
    const cropW = sourceIsWider
      ? Math.min(source.width, floorEven((source.height * rw) / rh))
      : floorEven(source.width);
    const cropH = sourceIsWider
      ? floorEven(source.height)
      : Math.min(source.height, floorEven((source.width * rh) / rw));
    const p = POSITION_FACTOR[o.position];
    const crop: Rect = {
      x: evenOffset((source.width - cropW) * p),
      y: evenOffset((source.height - cropH) * p),
      width: cropW,
      height: cropH,
    };
    const output = cappedSize({ width: cropW, height: cropH }, [rw, rh], o.maxShortSide);
    return { kind: 'crop', source, crop, output };
  }

  // Smallest canvas of the target ratio that holds the whole frame.
  const canvas: Size = sourceIsWider
    ? { width: source.width, height: (source.width * rh) / rw }
    : { width: (source.height * rw) / rh, height: source.height };
  const output = cappedSize(canvas, [rw, rh], o.maxShortSide);
  const scale = Math.min(output.width / source.width, output.height / source.height);
  const width = Math.min(output.width, roundEven(source.width * scale));
  const height = Math.min(output.height, roundEven(source.height * scale));
  const video: Rect = {
    x: evenOffset((output.width - width) / 2),
    y: evenOffset((output.height - height) / 2),
    width,
    height,
  };
  return { kind: 'pad', source, output, video };
}

/** True when a crop plan actually cuts something away (so the position control matters). */
export function cropsAway(plan: FramePlan): 'horizontal' | 'vertical' | null {
  if (plan.kind !== 'crop') return null;
  if (plan.crop.width < plan.source.width - 2) return 'horizontal';
  if (plan.crop.height < plan.source.height - 2) return 'vertical';
  return null;
}

/** Rotation + flip filters. 180° is folded into the flips (hflip+vflip == rotate 180). */
export function orientFilters(o: Pick<CropOptions, 'rotation' | 'flipH' | 'flipV'>): string[] {
  const filters: string[] = [];
  if (o.rotation === 90) filters.push('transpose=clock');
  if (o.rotation === 270) filters.push('transpose=cclock');
  const half = o.rotation === 180;
  if (o.flipH !== half) filters.push('hflip');
  if (o.flipV !== half) filters.push('vflip');
  return filters;
}

/** Size of the small, blurred background before it is scaled up to the canvas. */
export function blurBackgroundSize(output: Size): Size {
  return { width: floorEven(output.width / 4), height: floorEven(output.height / 4) };
}

/** Cover-scale size of `source` for `box` (both sides >= box, even). */
export function coverSize(source: Size, box: Size): Size {
  const s = Math.max(box.width / source.width, box.height / source.height);
  return {
    width: Math.max(box.width, roundEven(source.width * s)),
    height: Math.max(box.height, roundEven(source.height * s)),
  };
}

/**
 * boxblur needs 2 × radius <= the smallest plane side; yuv420 chroma planes are half size,
 * so keep the radius within a quarter of the short side.
 */
export function blurRadius(small: Size): number {
  return Math.max(0, Math.min(12, Math.floor(Math.min(small.width, small.height) / 4)));
}

const scale = (s: Size) => `scale=${s.width}:${s.height}`;

/** The `-filter_complex` graph. Input is `[0:v:0]`, output is `[vout]`. */
export function buildFilterGraph(plan: FramePlan, o: CropOptions): string {
  const orient = orientFilters(o);

  if (plan.kind === 'crop') {
    const { crop, source, output } = plan;
    const chain = [...orient];
    if (crop.width !== source.width || crop.height !== source.height) {
      chain.push(`crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`);
    }
    if (output.width !== crop.width || output.height !== crop.height) chain.push(scale(output));
    chain.push('setsar=1', 'format=yuv420p');
    return `[0:v:0]${chain.join(',')}[vout]`;
  }

  const { output, video } = plan;
  const fg = scale(video);

  if (o.background !== 'blur') {
    const chain = [
      ...orient,
      fg,
      'setsar=1',
      `pad=${output.width}:${output.height}:${video.x}:${video.y}:color=${o.background}`,
      'format=yuv420p',
    ];
    return `[0:v:0]${chain.join(',')}[vout]`;
  }

  // Blurred backdrop: blur a small cover-scaled copy (cheap), scale it up, overlay the fitted video.
  const small = blurBackgroundSize(output);
  const cover = coverSize(plan.source, small);
  const radius = blurRadius(small);
  const head = orient.length > 0 ? `${orient.join(',')},` : '';
  return [
    `[0:v:0]${head}split=2[bgsrc][fgsrc]`,
    `[bgsrc]${scale(cover)},crop=${small.width}:${small.height},boxblur=${radius}:2,${scale(output)},setsar=1[bg]`,
    `[fgsrc]${fg},setsar=1[fg]`,
    `[bg][fg]overlay=${video.x}:${video.y},format=yuv420p[vout]`,
  ].join(';');
}

export type AudioMode = 'copy' | 'aac';

export function buildCropArgs(
  inputPath: string,
  outputPath: string,
  plan: FramePlan,
  o: CropOptions,
  audio: AudioMode,
): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-i',
    inputPath,
    '-filter_complex',
    buildFilterGraph(plan, o),
    '-map',
    '[vout]',
    '-map',
    '0:a:0?',
    // Same encoder settings as video-speed (known to work with the bundled build).
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    ...(audio === 'copy' ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k']),
    '-movflags',
    '+faststart',
    outputPath,
  ];
}

/** Decodes one frame so FFmpeg prints the autorotated output size. */
export function buildProbeArgs(inputPath: string): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-i',
    inputPath,
    '-map',
    '0:v:0',
    '-frames:v',
    '1',
    '-map_metadata',
    '-1',
    '-f',
    'null',
    '-',
  ];
}

const SIZE_RE = /Video:.*?[\s,](\d{2,5})x(\d{2,5})(?=[\s,[]|$)/;

/**
 * Upright (displayed) size from FFmpeg's log. Prefers the output stream (already autorotated);
 * falls back to the input stream + its rotation side data.
 */
export function parseDisplaySize(log: string): Size | null {
  const outAt = log.lastIndexOf('Output #0');
  if (outAt >= 0) {
    const m = SIZE_RE.exec(log.slice(outAt));
    if (m) return { width: Number(m[1]), height: Number(m[2]) };
  }
  const m = SIZE_RE.exec(log);
  if (!m) return null;
  const size = { width: Number(m[1]), height: Number(m[2]) };
  const rot =
    /rotation of (-?\d+(?:\.\d+)?) degrees/.exec(log) ?? /\brotate\s*:\s*(-?\d+)/.exec(log);
  const quarter = rot ? Math.abs(Math.round(Number(rot[1]))) % 180 === 90 : false;
  return quarter ? { width: size.height, height: size.width } : size;
}

export function outputSuffix(o: CropOptions): string {
  const parts: string[] = [];
  if (o.aspect !== 'original') {
    parts.push(o.fit === 'crop' ? 'crop' : 'fit', o.aspect.replace(':', 'x'));
  }
  if (o.rotation !== 0) parts.push(`rot${o.rotation}`);
  if (o.flipH) parts.push('fliph');
  if (o.flipV) parts.push('flipv');
  return parts.length > 0 ? `-${parts.join('-')}` : '-edited';
}

/** `file:///a%20b.mp4` -> `/a b.mp4`. Throws for content:// and other non-local URIs. */
export function toLocalPath(uri: string): string {
  if (uri.startsWith('/')) return uri;
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(uri);
  if (!match || match[1].toLowerCase() !== 'file') {
    throw new Error(
      `Only local video files are supported (got ${match ? `${match[1]}://` : uri}). Pick the file again.`,
    );
  }
  return decodeURIComponent(uri.replace(/^file:\/\//i, ''));
}

/** Fractions (0–1) of the preview box, for the framing overlay. */
export type PreviewLayout = {
  /** width / height of the preview box. */
  aspect: number;
  /** Where the (rotated) video sits in the box. */
  video: Rect;
  /** Kept region (crop mode); everything outside it is masked. */
  keep: Rect | null;
};

export function previewLayout(plan: FramePlan): PreviewLayout {
  if (plan.kind === 'crop') {
    const { source, crop } = plan;
    return {
      aspect: source.width / source.height,
      video: { x: 0, y: 0, width: 1, height: 1 },
      keep: {
        x: crop.x / source.width,
        y: crop.y / source.height,
        width: crop.width / source.width,
        height: crop.height / source.height,
      },
    };
  }
  const { output, video } = plan;
  return {
    aspect: output.width / output.height,
    video: {
      x: video.x / output.width,
      y: video.y / output.height,
      width: video.width / output.width,
      height: video.height / output.height,
    },
    keep: null,
  };
}
