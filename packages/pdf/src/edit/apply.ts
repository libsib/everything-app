/**
 * Draws Edit PDF annotations into a loaded document. Positions are worked out in visual space
 * and mapped into each page's own coordinates (rotation and CropBox aware), the same way the
 * signature tool does, so things land where the preview shows them.
 *
 * Redactions are drawn here as solid black boxes too; that alone is NOT secure (the text is
 * still underneath). The app then renders those pages to images and `redactPages` swaps
 * them in, which is what actually removes the text.
 */
import { embedImageBytes } from '../core/embed';
import { PdfError } from '../core/errors';
import { frameOf } from '../core/frame';
import {
  degrees,
  rgb,
  StandardFonts,
  type PDFDocument,
  type PDFFont,
  type PDFImage,
} from '../core/pdfLib';
import { visualRectToPage, visualToPage, type PageFrame, type Rect } from '../placement';
import { sanitize } from '../text-to-pdf/layout';
import { HIGHLIGHT, TEXT_COLORS, TEXT_LINE_HEIGHT, type Annotation } from './annotations';

/** Image bytes (PNG or JPEG) by `ImageAnnotation.imageId`. */
export type EditImages = Readonly<Record<string, Uint8Array>>;

export type ApplyResult = { replaced: number };

/** A rect in page fractions → points in visual space. */
function toVisual(f: PageFrame, r: Rect): Rect {
  return {
    x: r.x * f.width,
    y: r.y * f.height,
    width: r.width * f.width,
    height: r.height * f.height,
  };
}

export async function applyEdits(
  doc: PDFDocument,
  annotations: readonly Annotation[],
  images: EditImages = {},
): Promise<ApplyResult> {
  const count = doc.getPageCount();
  let font: PDFFont | null = null;
  let supported: Set<number> | null = null;
  const embedded = new Map<string, PDFImage>();
  let replaced = 0;

  for (const a of annotations) {
    if (!Number.isInteger(a.page) || a.page < 0 || a.page >= count) {
      throw new PdfError(`Page ${a.page + 1} is not in this PDF.`);
    }
    const page = doc.getPage(a.page);
    const f = frameOf(page);
    const v = toVisual(f, a.rect);

    switch (a.kind) {
      case 'highlight':
      case 'whiteout':
      case 'redact': {
        const r = visualRectToPage(f, v);
        const color =
          a.kind === 'highlight'
            ? rgb(...HIGHLIGHT.rgb)
            : a.kind === 'whiteout'
              ? rgb(1, 1, 1)
              : rgb(0, 0, 0);
        page.drawRectangle({
          ...r,
          color,
          opacity: a.kind === 'highlight' ? HIGHLIGHT.opacity : 1,
          borderWidth: 0,
        });
        break;
      }
      case 'image': {
        const bytes = images[a.imageId];
        if (!bytes) throw new PdfError('An image is missing. Add it again.');
        let image = embedded.get(a.imageId);
        if (!image) {
          image = await embedImageBytes(doc, bytes);
          embedded.set(a.imageId, image);
        }
        // Anchor at the visual bottom-left corner and rotate with the page, so it shows upright.
        const origin = visualToPage(f, v.x, v.y + v.height);
        page.drawImage(image, {
          x: origin.x,
          y: origin.y,
          width: v.width,
          height: v.height,
          rotate: degrees(f.rotation),
        });
        break;
      }
      case 'text': {
        font ??= await doc.embedFont(StandardFonts.Helvetica);
        supported ??= new Set(font.getCharacterSet());
        const clean = sanitize(a.text, supported);
        replaced += clean.replaced;
        const [r, g, b] = TEXT_COLORS[a.color].rgb;
        const lineH = a.size * TEXT_LINE_HEIGHT;
        clean.text.split('\n').forEach((line, i) => {
          if (!line) return;
          // Baseline of line i, from the top of the box (ascent ≈ 0.8 em, half-leading above).
          const baseline = v.y + i * lineH + (lineH - a.size) / 2 + a.size * 0.8;
          const start = visualToPage(f, v.x, baseline);
          page.drawText(line, {
            x: start.x,
            y: start.y,
            size: a.size,
            font: font!,
            color: rgb(r, g, b),
            rotate: degrees(f.rotation),
          });
        });
        break;
      }
    }
  }
  return { replaced };
}
