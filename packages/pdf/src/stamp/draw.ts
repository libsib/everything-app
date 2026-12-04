/**
 * Draws a watermark or page numbers onto every page of an already-loaded PDF.
 *
 * Positions are worked out in "visual" space — the page as the reader sees it,
 * after the page's /Rotate is applied — and then mapped back into the page's own
 * coordinate space, so a rotated page still gets upright text in the right spot.
 */
import { PdfError } from '../core/errors';
import { degrees, rgb, StandardFonts, type PDFDocument } from '../core/pdfLib';

import type { NumberOptions, WatermarkOptions, WatermarkStrength } from './options';

type PdfPage = ReturnType<PDFDocument['getPage']>;
type PdfFont = Awaited<ReturnType<PDFDocument['embedFont']>>;

/** A page's visible box plus its clockwise rotation, with the size as displayed. */
type Frame = {
  box: { x: number; y: number; width: number; height: number };
  rotation: 0 | 90 | 180 | 270;
  width: number;
  height: number;
};

const OPACITY: Record<WatermarkStrength, number> = { light: 0.2, medium: 0.35, strong: 0.6 };
const WATERMARK_COLOR = rgb(0.45, 0.45, 0.45);
const NUMBER_COLOR = rgb(0.2, 0.2, 0.2);

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function frameOf(page: PdfPage): Frame {
  const box = page.getCropBox();
  const angle = ((Math.round(page.getRotation().angle / 90) * 90) % 360) + 360;
  const rotation = (angle % 360) as Frame['rotation'];
  const sideways = rotation === 90 || rotation === 270;
  return {
    box,
    rotation,
    width: sideways ? box.height : box.width,
    height: sideways ? box.width : box.height,
  };
}

/** Maps a point from visual space (origin bottom-left as displayed) to page space. */
function toPageSpace(f: Frame, vx: number, vy: number): { x: number; y: number } {
  const { x, y, width: w, height: h } = f.box;
  switch (f.rotation) {
    case 90:
      return { x: x + w - vy, y: y + vx };
    case 180:
      return { x: x + w - vx, y: y + h - vy };
    case 270:
      return { x: x + vy, y: y + h - vx };
    default:
      return { x: x + vx, y: y + vy };
  }
}

type DrawSpec = {
  font: PdfFont;
  size: number;
  /** Visual centre of the text. */
  cx: number;
  cy: number;
  /** Counter-clockwise angle as seen by the reader. */
  angle: number;
  color: ReturnType<typeof rgb>;
  opacity: number;
};

/** Draws `text` centred on (cx, cy) in visual space, upright for the reader. */
function drawCentered(page: PdfPage, f: Frame, text: string, s: DrawSpec) {
  const halfW = s.font.widthOfTextAtSize(text, s.size) / 2;
  const halfH = s.font.heightAtSize(s.size, { descender: false }) / 2;
  const rad = (s.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // drawText anchors at the baseline start; step back from the centre along the rotated axes.
  const start = toPageSpace(f, s.cx - halfW * cos + halfH * sin, s.cy - halfW * sin - halfH * cos);
  page.drawText(text, {
    x: start.x,
    y: start.y,
    size: s.size,
    font: s.font,
    color: s.color,
    opacity: s.opacity,
    rotate: degrees((s.angle + f.rotation) % 360),
  });
}

/** Collapses whitespace and rejects characters the standard PDF fonts can't draw. */
function cleanText(raw: string, font: PdfFont): string {
  const text = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!text) throw new PdfError('Type the watermark text first.');
  const supported = new Set(font.getCharacterSet());
  const bad = [...new Set([...text].filter((ch) => !supported.has(ch.codePointAt(0) ?? 0)))];
  if (bad.length > 0) {
    throw new PdfError(
      `Can't use ${bad.slice(0, 5).join(' ')} in a watermark. Use Latin letters, numbers and common symbols.`,
    );
  }
  return text;
}

export async function drawWatermark(doc: PDFDocument, options: WatermarkOptions): Promise<void> {
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = cleanText(options.text, font);
  const unitWidth = font.widthOfTextAtSize(text, 1);
  const opacity = OPACITY[options.strength];

  for (const page of doc.getPages()) {
    const f = frameOf(page);
    const short = Math.min(f.width, f.height);
    const base = { font, color: WATERMARK_COLOR, opacity };

    if (options.position === 'diagonal') {
      const size = Math.min((Math.hypot(f.width, f.height) * 0.7) / unitWidth, short * 0.22);
      const angle = (Math.atan2(f.height, f.width) * 180) / Math.PI;
      drawCentered(page, f, text, { ...base, size, angle, cx: f.width / 2, cy: f.height / 2 });
    } else if (options.position === 'center') {
      const size = Math.min((f.width * 0.8) / unitWidth, short * 0.18);
      drawCentered(page, f, text, { ...base, size, angle: 0, cx: f.width / 2, cy: f.height / 2 });
    } else {
      const size = Math.min((f.width * 0.85) / unitWidth, clamp(short * 0.04, 10, 36));
      const cy = clamp(short * 0.05, 14, 40) + size / 2;
      drawCentered(page, f, text, { ...base, size, angle: 0, cx: f.width / 2, cy });
    }
  }
}

function numberLabel(n: number, total: number, format: NumberOptions['format']): string {
  if (format === 'of-total') return `${n} of ${total}`;
  if (format === 'page') return `Page ${n}`;
  return String(n);
}

export async function drawPageNumbers(doc: PDFDocument, options: NumberOptions): Promise<void> {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();

  for (const [i, page] of pages.entries()) {
    const f = frameOf(page);
    const short = Math.min(f.width, f.height);
    const size = clamp(short * 0.018, 8, 14);
    const margin = clamp(short * 0.05, 14, 40);
    const label = numberLabel(i + 1, pages.length, options.format);
    const halfW = font.widthOfTextAtSize(label, size) / 2;

    const cx = options.position === 'bottom-center' ? f.width / 2 : f.width - margin - halfW;
    const cy = options.position === 'top-right' ? f.height - margin - size / 2 : margin + size / 2;
    drawCentered(page, f, label, {
      font,
      size,
      cx,
      cy,
      angle: 0,
      color: NUMBER_COLOR,
      opacity: 1,
    });
  }
}
