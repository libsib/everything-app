/**
 * Draws a signature (vector paths) and optional date onto pages of a loaded PDF.
 *
 * The layout is worked out in visual space (the page as displayed, after /Rotate) and each
 * point is mapped back into the page's own coordinates, so the signature lands where the
 * preview shows it, upright, on rotated pages and pages with an offset CropBox.
 */
import { PdfError } from '../core/errors';
import { degrees, rgb, StandardFonts, type PDFDocument } from '../core/pdfLib';

import { layoutSignature, type Placement } from './placement';
import { INK, PEN_WIDTH, signatureBounds, strokePath, type Signature } from './signature';

type PdfPage = ReturnType<PDFDocument['getPage']>;

/** A page's visible box plus its clockwise rotation, with the size as displayed. */
type Frame = {
  box: { x: number; y: number; width: number; height: number };
  rotation: 0 | 90 | 180 | 270;
  width: number;
  height: number;
};

/** pdf-lib's LineCapStyle.Round (the enum isn't re-exported from core). */
const ROUND_CAP = 1;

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

/** Maps a visual point (origin top-left, y down) to page space (PDF user units). */
function toPageSpace(f: Frame, vx: number, vyTop: number): { x: number; y: number } {
  const vy = f.height - vyTop;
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

export type SignOptions = {
  signature: Signature;
  placement: Placement;
  /** 0-based page indexes to sign. */
  pages: readonly number[];
  /** Date text drawn under the signature when `placement.withDate` is set. */
  date: string;
};

export async function drawSignature(doc: PDFDocument, options: SignOptions): Promise<void> {
  const { signature, placement, pages, date } = options;
  const bounds = signatureBounds(signature.strokes);
  if (!bounds) throw new PdfError('Draw your signature first.');
  const [r, g, b] = INK[signature.color].rgb;
  const color = rgb(r, g, b);
  const font = placement.withDate ? await doc.embedFont(StandardFonts.Helvetica) : null;

  for (const index of pages) {
    const page = doc.getPage(index);
    const f = frameOf(page);
    const layout = layoutSignature(f, bounds.height / bounds.width, placement);
    const k = layout.sig.width / bounds.width;

    // drawSvgPath flips y (SVG y-down → PDF y-up) around (x, y) = (0, 0), so emit page-space
    // points with y negated: they come out exactly at the mapped page coordinates.
    const toSvg = (p: { x: number; y: number }) => {
      const q = toPageSpace(
        f,
        layout.sig.x + (p.x - bounds.x) * k,
        layout.sig.y + (p.y - bounds.y) * k,
      );
      return { x: q.x, y: -q.y };
    };
    const path = signature.strokes.map((s) => strokePath(s, toSvg)).join(' ');
    page.drawSvgPath(path, {
      x: 0,
      y: 0,
      borderColor: color,
      borderWidth: PEN_WIDTH * k,
      borderLineCap: ROUND_CAP,
    });

    if (font && layout.date) {
      const { cx, baseline, size } = layout.date;
      const start = toPageSpace(f, cx - font.widthOfTextAtSize(date, size) / 2, baseline);
      page.drawText(date, {
        x: start.x,
        y: start.y,
        size,
        font,
        color,
        rotate: degrees(f.rotation),
      });
    }
  }
}
