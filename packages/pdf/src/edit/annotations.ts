/**
 * Edit PDF: the annotations a user places on pages, as plain data, plus the undo history.
 * No pdf-lib here (pages import it); drawing them is `applyEdits` in `./apply`.
 *
 * Every position is a `Rect` in page fractions of the page as displayed (see
 * `@everything/pdf/placement`), so previews of any size and the PDF agree.
 */
import { fitAspect, moveRect, rectAround, rectFromDrag, type Point, type Rect } from '../placement';

export type EditTool = 'text' | 'image' | 'highlight' | 'whiteout' | 'redact';
export type TextColor = 'black' | 'gray' | 'red' | 'blue';

type Base = { id: string; page: number; rect: Rect };

/** Text: `rect` is the box the lines take up (its size follows the text and font size). */
export type TextAnnotation = Base & { kind: 'text'; text: string; size: number; color: TextColor };
/** An image: the app keeps its bytes (PNG/JPEG) by `imageId`. */
export type ImageAnnotation = Base & { kind: 'image'; imageId: string; aspect: number };
export type BoxAnnotation = Base & { kind: 'highlight' | 'whiteout' | 'redact' };
export type Annotation = TextAnnotation | ImageAnnotation | BoxAnnotation;

export const TOOL_OPTIONS = [
  { value: 'text', label: 'Text', icon: 'format-text' },
  { value: 'image', label: 'Image', icon: 'image-outline' },
  { value: 'highlight', label: 'Highlight', icon: 'marker' },
  { value: 'whiteout', label: 'White-out', icon: 'eraser' },
  { value: 'redact', label: 'Redact', icon: 'shield-lock-outline' },
] as const satisfies readonly { value: EditTool; label: string; icon: string }[];

export const TEXT_COLORS: Record<
  TextColor,
  { label: string; hex: string; rgb: [number, number, number] }
> = {
  black: { label: 'Black', hex: '#111111', rgb: [0.067, 0.067, 0.067] },
  gray: { label: 'Gray', hex: '#6B6B6B', rgb: [0.42, 0.42, 0.42] },
  red: { label: 'Red', hex: '#C62828', rgb: [0.776, 0.157, 0.157] },
  blue: { label: 'Blue', hex: '#1D3FBF', rgb: [0.114, 0.247, 0.749] },
};

export const TEXT_COLOR_OPTIONS = (Object.keys(TEXT_COLORS) as TextColor[]).map((value) => ({
  value,
  label: TEXT_COLORS[value].label,
}));

/** Font sizes in points. */
export const TEXT_SIZE_OPTIONS = [
  { value: 10, label: '10' },
  { value: 12, label: '12' },
  { value: 16, label: '16' },
  { value: 24, label: '24' },
  { value: 36, label: '36' },
] as const;

/** Translucent yellow, like a highlighter pen. */
export const HIGHLIGHT = {
  hex: '#FFE14D',
  rgb: [1, 0.882, 0.302] as [number, number, number],
  opacity: 0.4,
};

/** Line height of placed text, as a multiple of the font size. */
export const TEXT_LINE_HEIGHT = 1.2;
/** Average Helvetica glyph width in ems; only used to size the box around typed text. */
const AVG_GLYPH_EM = 0.55;

/** Redacted pages are rendered at this resolution before they replace the original. */
export const REDACT_DPI = 200;

export const WHITEOUT_NOTE =
  'White-out only covers what is underneath. It is not secure: the text is still in the file and can be copied. Use Redact to remove it.';
export const REDACT_NOTE =
  'Redacted pages are turned into images, so the covered text is removed for good. The rest of the text on those pages can no longer be selected or searched.';

/** Default size of a box placed with a tap, in page fractions of the width / height. */
export const DEFAULT_BOX = { width: 0.3, height: 0.04 };
/** Default width of an image placed with a tap (fraction of the page width). */
export const DEFAULT_IMAGE_WIDTH = 0.3;
/** Drags smaller than this (page fraction) count as a tap. */
export const MIN_DRAG = 0.01;

/**
 * The box typed text takes up, in page fractions, for a page of `page` points. Estimated
 * from an average glyph width: good enough for selection and drag handles.
 */
export function textBoxSize(
  text: string,
  size: number,
  page: { width: number; height: number },
): { width: number; height: number } {
  const lines = text.split('\n');
  const longest = Math.max(1, ...lines.map((l) => l.length));
  return {
    width: Math.min(1, (longest * size * AVG_GLYPH_EM) / page.width),
    height: Math.min(1, (lines.length * size * TEXT_LINE_HEIGHT) / page.height),
  };
}

/** Pixel width to render a page `widthPt` wide at `dpi` (redaction rasterizing). */
export function renderWidthAt(widthPt: number, dpi = REDACT_DPI): number {
  return Math.max(1, Math.round((widthPt / 72) * dpi));
}

/** Sorted indexes of pages that have at least one redaction. */
export function redactedPages(annotations: readonly Annotation[]): number[] {
  return [...new Set(annotations.filter((a) => a.kind === 'redact').map((a) => a.page))].sort(
    (a, b) => a - b,
  );
}

export function onPage(annotations: readonly Annotation[], page: number): Annotation[] {
  return annotations.filter((a) => a.page === page);
}

export function annotationLabel(a: Annotation): string {
  switch (a.kind) {
    case 'text': {
      const first = a.text.split('\n')[0].trim();
      return first.length > 24 ? `Text: ${first.slice(0, 24)}…` : `Text: ${first}`;
    }
    case 'image':
      return 'Image';
    case 'highlight':
      return 'Highlight';
    case 'whiteout':
      return 'White-out';
    case 'redact':
      return 'Redaction';
  }
}

// ---- Placing a new annotation ---------------------------------------------------------------

/** True if the pointer moved far enough from `start` to count as a drag (not a tap). */
export function isDrag(start: Point, end: Point): boolean {
  return Math.abs(end.x - start.x) >= MIN_DRAG || Math.abs(end.y - start.y) >= MIN_DRAG;
}

export type PlaceInput = {
  tool: EditTool;
  /** Where the pointer went down and came up, in page fractions. */
  start: Point;
  end: Point;
  /** The page's displayed size in points. */
  page: { width: number; height: number };
  /** For text: what to place and how big. */
  text?: { text: string; size: number };
  /** For images: height / width. */
  imageAspect?: number;
};

/**
 * Where a tap or drag puts a new annotation. Boxes follow the drag (a tap gives a default
 * box); text starts at the tap; images fill the dragged box keeping their shape (a tap gives
 * a default width). Everything stays on the page. Null when there is nothing to place.
 */
export function placementRect({
  tool,
  start,
  end,
  page,
  text,
  imageAspect,
}: PlaceInput): Rect | null {
  const dragged = isDrag(start, end);
  const pageAspect = page.height / page.width;
  if (tool === 'text') {
    if (!text || !text.text.trim()) return null;
    const box = textBoxSize(text.text, text.size, page);
    return moveRect({ x: start.x, y: start.y, ...box }, 0, 0);
  }
  if (tool === 'image') {
    if (!imageAspect || !(imageAspect > 0)) return null;
    if (dragged) return fitAspect(rectFromDrag(start, end), imageAspect, pageAspect);
    let w = DEFAULT_IMAGE_WIDTH;
    let h = (w * imageAspect) / pageAspect;
    if (h > 0.5) {
      w *= 0.5 / h;
      h = 0.5;
    }
    return rectAround(start, w, h);
  }
  const drag = rectFromDrag(start, end);
  return dragged && drag.width >= MIN_DRAG && drag.height >= MIN_DRAG
    ? drag
    : rectAround(start, DEFAULT_BOX.width, DEFAULT_BOX.height);
}

export type NewAnnotationOptions = {
  text?: string;
  size?: number;
  color?: TextColor;
  imageId?: string;
  imageAspect?: number;
};

/** A new annotation of `tool` on `page` at `rect`, with a fresh id. */
export function createAnnotation(
  tool: EditTool,
  page: number,
  rect: Rect,
  o: NewAnnotationOptions = {},
): Annotation {
  const id = newAnnotationId();
  switch (tool) {
    case 'text':
      return {
        id,
        page,
        rect,
        kind: 'text',
        text: o.text ?? '',
        size: o.size ?? 12,
        color: o.color ?? 'black',
      };
    case 'image':
      return {
        id,
        page,
        rect,
        kind: 'image',
        imageId: o.imageId ?? '',
        aspect: o.imageAspect ?? 1,
      };
    default:
      return { id, page, rect, kind: tool };
  }
}

// ---- Undo history ---------------------------------------------------------------------------

export type EditHistory = { past: Annotation[][]; present: Annotation[] };

export const emptyHistory = (): EditHistory => ({ past: [], present: [] });

/** Most undo steps kept. */
const MAX_UNDO = 100;

/** A new state, with the current one saved for undo. */
export function commit(h: EditHistory, next: Annotation[]): EditHistory {
  return { past: [...h.past, h.present].slice(-MAX_UNDO), present: next };
}

export function undo(h: EditHistory): EditHistory {
  if (h.past.length === 0) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1] };
}

export const canUndo = (h: EditHistory) => h.past.length > 0;

export function addAnnotation(h: EditHistory, a: Annotation): EditHistory {
  return commit(h, [...h.present, a]);
}

export function removeAnnotation(h: EditHistory, id: string): EditHistory {
  return commit(
    h,
    h.present.filter((a) => a.id !== id),
  );
}

export function updateAnnotation(
  h: EditHistory,
  id: string,
  patch: Partial<Annotation>,
): EditHistory {
  return commit(
    h,
    h.present.map((a) => (a.id === id ? ({ ...a, ...patch } as Annotation) : a)),
  );
}

let seq = 0;
/** A unique id for a new annotation (unique within the session). */
export function newAnnotationId(): string {
  seq += 1;
  return `a${Date.now().toString(36)}${seq.toString(36)}`;
}
