/**
 * Device side of Edit PDF: page renders for the editor, picked images, and saving. Redacted
 * pages are rendered by the native page renderer (with the black boxes already drawn on top
 * of everything) and swapped in as images by `redactPages`, so the text under them is gone.
 */
import { File } from 'expo-file-system';

import {
  applyEdits,
  redactPages,
  renderWidthAt,
  type Annotation,
  type EditImages,
} from '@everything/pdf/edit';
import { makeFrame } from '@everything/pdf/placement';

import {
  baseName,
  deleteFile,
  pickImage,
  transformImage,
  writeOutput,
  type OutputFile,
  type PickedFile,
} from '@/core/media';
import { loadPdf, renderPdfPage, savePdf, savePdfBytes, type PdfThumb } from '@/core/pdf';

/** Width of the page editor's image, in pixels. */
const PREVIEW_PX = 1080;
/** Redacted pages are rendered at ~200 dpi, but never wider than this (memory). */
const REDACT_MAX_PX = 2480;
const IMAGE_MAX_EDGE = 1600;

export type EditImage = { uri: string; aspect: number };

/** Every page's displayed size in points (after rotation), for sizing text in the editor. */
export async function pageSizes(pdfUri: string): Promise<{ width: number; height: number }[]> {
  const doc = await loadPdf(pdfUri);
  return doc.getPages().map((page) => {
    const { width, height } = makeFrame(page.getCropBox(), page.getRotation().angle);
    return { width, height };
  });
}

/** A sharp image of one page for the editor. The caller deletes it when done. */
export function renderEditPage(pdfUri: string, index: number): Promise<PdfThumb> {
  return renderPdfPage(pdfUri, index, { maxWidth: PREVIEW_PX, quality: 85 });
}

/** Picks an image (PNG stays PNG for transparent stamps; others become JPEG). Null if cancelled. */
export async function pickEditImage(): Promise<EditImage | null> {
  const picked = await pickImage();
  if (!picked) return null;
  const out = await transformImage(picked.uri, {
    width: picked.width,
    height: picked.height,
    maxEdge: IMAGE_MAX_EDGE,
    format: picked.mimeType === 'image/png' ? 'png' : 'jpeg',
    quality: 0.9,
  });
  return { uri: out.uri, aspect: out.height / out.width };
}

export type SaveResult = { file: OutputFile; redacted: number[]; replaced: number };

export async function saveEditedPdf(
  file: PickedFile,
  annotations: readonly Annotation[],
  images: ReadonlyMap<string, EditImage>,
  onProgress: (label: string) => void,
): Promise<SaveResult> {
  const doc = await loadPdf(file.uri);
  const bytes: Record<string, Uint8Array> = {};
  for (const a of annotations) {
    if (a.kind !== 'image' || bytes[a.imageId]) continue;
    const img = images.get(a.imageId);
    if (img) bytes[a.imageId] = await new File(img.uri).bytes();
  }
  onProgress('Applying edits…');
  const { redacted, replaced } = await applyEdits(doc, annotations, bytes as EditImages);
  const name = `${baseName(file.name)}-edited.pdf`;
  if (redacted.length === 0) return { file: await savePdf(doc, name), redacted, replaced };

  // Render the drawn pages (boxes on top), then rebuild the PDF with those images.
  const stage = await writeOutput('edit-stage.pdf', await savePdfBytes(doc));
  const renders: string[] = [];
  try {
    const pages = new Map<number, Uint8Array>();
    for (const i of redacted) {
      onProgress(`Redacting page ${i + 1}…`);
      const page = doc.getPage(i);
      const { width } = makeFrame(page.getCropBox(), page.getRotation().angle);
      const image = await renderPdfPage(stage.uri, i, {
        maxWidth: Math.min(REDACT_MAX_PX, renderWidthAt(width)),
        quality: 90,
      });
      renders.push(image.uri);
      pages.set(i, await new File(image.uri).bytes());
    }
    onProgress('Saving…');
    const out = await redactPages(doc, pages);
    return { file: await savePdf(out, name), redacted, replaced };
  } finally {
    deleteFile(stage.uri);
    renders.forEach(deleteFile);
  }
}
