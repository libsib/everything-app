/**
 * Real redaction: pages with redactions are replaced by an image of the page with the black
 * boxes already burned into the pixels. The new document is built from scratch, so the old
 * page objects, their content streams (the text) and their images never reach the output.
 *
 * Rendering is platform-specific (pdf.js on the web, the native renderer in the app), so the
 * caller renders `applyEdits`' output and hands the JPEGs to `redactPages`.
 */
import { PdfError } from '../core/errors';
import { frameOf } from '../core/frame';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRef,
  PDFStream,
  type PDFObject,
} from '../core/pdfLib';

const N = {
  Annots: PDFName.of('Annots'),
  P: PDFName.of('P'),
  Parent: PDFName.of('Parent'),
  Dest: PDFName.of('Dest'),
  A: PDFName.of('A'),
  S: PDFName.of('S'),
  D: PDFName.of('D'),
  GoTo: PDFName.of('GoTo'),
  Popup: PDFName.of('Popup'),
  IRT: PDFName.of('IRT'),
  Type: PDFName.of('Type'),
  Page: PDFName.of('Page'),
};

/**
 * Cuts the links that would drag other pages along when a page is copied: an annotation's
 * page (/P), internal link targets (/Dest, GoTo actions), form-field parents (whose other
 * widgets point at their pages), popups and replies. URL links and how widgets look stay.
 */
function detachAnnotations(doc: PDFDocument, index: number) {
  const annots = doc.getPage(index).node.lookupMaybe(N.Annots, PDFArray);
  if (!annots) return;
  for (let i = 0; i < annots.size(); i++) {
    const annot = annots.lookupMaybe(i, PDFDict);
    if (!annot) continue;
    for (const key of [N.P, N.Parent, N.Dest, N.Popup, N.IRT]) annot.delete(key);
    const action = annot.lookupMaybe(N.A, PDFDict);
    if (action && action.lookup(N.S) !== PDFName.of('URI')) annot.delete(N.A);
  }
}

/** Every object reachable from the trailer (catalog and info). */
function reachable(doc: PDFDocument): Set<PDFRef> {
  const { context } = doc;
  const seen = new Set<PDFRef>();
  const stack: PDFObject[] = [];
  const { Root, Info } = context.trailerInfo;
  if (Root) stack.push(Root);
  if (Info) stack.push(Info);
  while (stack.length) {
    const obj = stack.pop()!;
    if (obj instanceof PDFRef) {
      if (seen.has(obj)) continue;
      seen.add(obj);
      const target = context.lookup(obj);
      if (target) stack.push(target);
    } else if (obj instanceof PDFDict) {
      for (const [, value] of obj.entries()) stack.push(value);
    } else if (obj instanceof PDFArray) {
      for (let i = 0; i < obj.size(); i++) stack.push(obj.get(i));
    } else if (obj instanceof PDFStream) {
      stack.push(obj.dict);
    }
  }
  return seen;
}

/** Deletes every object nothing points to (pdf-lib would otherwise save it). */
function dropUnreachable(doc: PDFDocument) {
  const keep = reachable(doc);
  for (const [ref] of doc.context.enumerateIndirectObjects()) {
    if (!keep.has(ref)) doc.context.delete(ref);
  }
}

/**
 * A copy of `src` where each page in `pageImages` (0-based index → JPEG of the rendered page)
 * is replaced by that image, at the page's displayed size. Other pages are copied as they are,
 * minus internal links and form-field ties (outlines and the form are not carried over).
 *
 * Fails closed: if any page object other than the output's own pages ends up in the file,
 * it throws instead of returning a document that might still hold the redacted text.
 */
export async function redactPages(
  src: PDFDocument,
  pageImages: ReadonlyMap<number, Uint8Array>,
): Promise<PDFDocument> {
  const count = src.getPageCount();
  for (const index of pageImages.keys()) {
    if (!Number.isInteger(index) || index < 0 || index >= count) {
      throw new PdfError(`Page ${index + 1} is not in this PDF.`);
    }
  }

  const keep = src.getPageIndices().filter((i) => !pageImages.has(i));
  for (const i of keep) detachAnnotations(src, i);

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, keep);
  const byIndex = new Map(keep.map((i, k) => [i, copied[k]]));
  for (let i = 0; i < count; i++) {
    const jpeg = pageImages.get(i);
    if (!jpeg) {
      out.addPage(byIndex.get(i)!);
      continue;
    }
    const f = frameOf(src.getPage(i));
    const image = await out.embedJpg(jpeg);
    const page = out.addPage([f.width, f.height]);
    page.drawImage(image, { x: 0, y: 0, width: f.width, height: f.height });
  }

  const title = src.getTitle();
  if (title) out.setTitle(title);

  dropUnreachable(out);
  const pages = new Set(out.getPages().map((p) => p.ref));
  for (const [ref, obj] of out.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict && obj.lookup(N.Type) === N.Page && !pages.has(ref)) {
      throw new PdfError('Could not redact this PDF safely. Nothing was saved.');
    }
  }
  return out;
}
