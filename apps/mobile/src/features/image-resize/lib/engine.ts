/**
 * Device side of Resize image. expo-image-manipulator crops and scales; letterboxing (fit
 * with borders) has no native "pad" on Android/iOS, so the screen draws the scaled photo on
 * a coloured view off screen and react-native-view-shot captures it (as the collage tool
 * does). The planning maths is `planResize` in @everything/media/image/resize.
 */
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import {
  copyToOutput,
  deleteFile,
  IMAGE_MIME,
  toFileUri,
  writeZip,
  type OutputFile,
  type PickedImage,
} from '@/core/media';
import { compressFormat, sourceFormat } from '@everything/media/image/compress';
import { IMAGE_FORMAT_EXT, type ImageFormat } from '@everything/media/image/convert';
import {
  planResize,
  resizedName,
  type Rect,
  type ResizeSpec,
  type Size,
} from '@everything/media/image/resize';
export type LetterboxViewRef = ComponentRef<typeof View>;

/** High quality: resizing shouldn't also visibly compress. */
const QUALITY = 0.92;

const SAVE_FORMAT: Record<ImageFormat, SaveFormat> = {
  jpeg: SaveFormat.JPEG,
  png: SaveFormat.PNG,
  webp: SaveFormat.WEBP,
};

/** What the screen draws for one letterboxed image: `uri` placed at `rect` on `target`. */
export type LetterboxJob = { uri: string; target: Size; rect: Rect; background: string };

/** Renders a LetterboxJob off screen and returns a temp PNG of it (the screen implements it). */
export type LetterboxRenderer = (job: LetterboxJob) => Promise<string>;

export type ResizedItem = { file: OutputFile; width: number; height: number };

export type ResizeResult = {
  files: OutputFile[];
  items: ResizedItem[];
  /** One MIME type when every output shares it, else image/*. */
  mimeType: string;
  failed: { name: string; message: string }[];
};

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Captures the letterbox view as a PNG. The screen sizes it in dp so its native size is the
 * target in pixels; any rounding pixel is fixed afterwards by `exactSize`.
 */
export async function captureLetterbox(view: RefObject<LetterboxViewRef | null>): Promise<string> {
  // Let the freshly loaded image reach the screen before snapshotting.
  await nextFrame();
  await nextFrame();
  return toFileUri(await captureRef(view, { format: 'png', result: 'tmpfile' }));
}

/** Scales `ref` to exactly `target` if layout rounding left it a pixel off. */
async function exactSize(ref: ImageRef, target: Size): Promise<ImageRef> {
  if (ref.width === target.width && ref.height === target.height) return ref;
  const fixed = await ImageManipulator.manipulate(ref).resize(target).renderAsync();
  ref.release();
  return fixed;
}

async function resizeOne(
  img: PickedImage,
  spec: ResizeSpec,
  letterbox: LetterboxRenderer,
): Promise<ResizedItem> {
  const decoded = await ImageManipulator.manipulate(img.uri).renderAsync();
  const temps: string[] = [];
  const refs: ImageRef[] = [decoded];
  try {
    const src = { width: decoded.width, height: decoded.height };
    const plan = planResize(src, spec);
    if (!plan.ok) throw new Error(`“${img.name}”: ${plan.message}`);
    const { target, placement } = plan;
    // Keeps JPEG/PNG/WebP; other types (HEIC, GIF…) become JPEG.
    const format = compressFormat('keep', sourceFormat(img.name, img.mimeType), true);

    let out: ImageRef;
    if (placement.kind === 'fill') {
      out = await ImageManipulator.manipulate(decoded)
        .crop(placement.crop)
        .resize(target)
        .renderAsync();
    } else if (!placement.letterboxed) {
      out = await ImageManipulator.manipulate(decoded).resize(target).renderAsync();
    } else {
      const { rect } = placement;
      const inner = await ImageManipulator.manipulate(decoded)
        .resize({ width: rect.width, height: rect.height })
        .renderAsync();
      refs.push(inner);
      const innerFile = await inner.saveAsync({ format: SaveFormat.PNG });
      temps.push(innerFile.uri);
      const background = spec.mode === 'social' ? spec.background : '#FFFFFF';
      const captured = await letterbox({ uri: innerFile.uri, target, rect, background });
      temps.push(captured);
      out = await ImageManipulator.manipulate(captured).renderAsync();
    }
    out = await exactSize(out, target);
    refs.push(out);

    const saved = await out.saveAsync({ format: SAVE_FORMAT[format], compress: QUALITY });
    temps.push(saved.uri);
    const file = await copyToOutput(
      saved.uri,
      resizedName(img.name, target, IMAGE_FORMAT_EXT[format]),
    );
    return { file, width: saved.width, height: saved.height };
  } finally {
    temps.forEach(deleteFile);
    for (const r of refs) {
      try {
        r.release();
      } catch {
        // already released
      }
    }
  }
}

/** Resizes each image in turn; files that fail are listed in `failed`, the rest go on. */
export async function resizeImages(
  images: readonly PickedImage[],
  spec: ResizeSpec,
  letterbox: LetterboxRenderer,
  onProgress: (fraction: number) => void,
): Promise<ResizeResult> {
  const items: ResizedItem[] = [];
  const failed: ResizeResult['failed'] = [];
  for (const [i, img] of images.entries()) {
    try {
      items.push(await resizeOne(img, spec, letterbox));
    } catch (e) {
      failed.push({ name: img.name, message: e instanceof Error ? e.message : String(e) });
    }
    onProgress((i + 1) / images.length);
  }
  if (items.length === 0 && failed.length > 0) throw new Error(failed[0].message);
  const files = items.map((i) => i.file);
  const mimes = new Set(files.map((f) => mimeOf(f.name)));
  return { files, items, failed, mimeType: mimes.size === 1 ? [...mimes][0] : 'image/*' };
}

function mimeOf(name: string): string {
  const n = name.toLowerCase();
  if (n.endsWith('.png')) return IMAGE_MIME.png;
  if (n.endsWith('.webp')) return IMAGE_MIME.webp;
  return IMAGE_MIME.jpeg;
}

/** Packs the outputs into one stored .zip, to share many photos at once. */
export async function zipOutputs(files: readonly OutputFile[]): Promise<OutputFile> {
  const entries = await Promise.all(
    files.map(async (f) => ({ name: f.name, bytes: await new File(f.uri).bytes() })),
  );
  return writeZip('resized-images.zip', entries);
}
