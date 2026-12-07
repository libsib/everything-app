/** Doc (EPUB, Word, Markdown, HTML, text, comic) → PDF with real, selectable text. */
import { rgb, type PDFDocument, type PDFImage } from '@everything/pdf';

import { runsText, type Block, type Doc, type Resource } from '../model';
import { columnWidths, drawTable } from './table';
import { BODY_PT, GREY, LIGHT, RULE, Writer, type PageSize, type TextSize } from './writer';

/**
 * Turns an image pdf-lib can't embed (WebP, GIF, BMP, SVG) into a JPEG or PNG. The app provides
 * this (canvas on the web, the image manipulator on the phone); null skips the image.
 */
export type ImageConverter = (res: Resource) => Promise<Uint8Array | null>;

export type DocPdfOptions = {
  pageSize: PageSize;
  textSize: TextSize;
  convertImage?: ImageConverter;
  /** Called with 0..1 as sections are laid out; awaited, so UI-thread callers can yield here. */
  onProgress?: (fraction: number) => void | Promise<void>;
  /** Checked between sections; throw to cancel. */
  signal?: { aborted: boolean };
};

export type DocPdf = { doc: PDFDocument; pages: number; replaced: number; skippedImages: number };

const HEADING_SCALE = [0, 1.9, 1.55, 1.3, 1.15, 1.05, 1] as const;

class Images {
  private cache = new Map<string, PDFImage | null>();
  skipped = 0;
  constructor(
    private pdf: PDFDocument,
    private doc: Doc,
    private convert?: ImageConverter,
  ) {}

  async get(src: string): Promise<PDFImage | null> {
    if (this.cache.has(src)) return this.cache.get(src)!;
    const res = this.doc.resources.get(src);
    let img: PDFImage | null = null;
    if (res) {
      try {
        if (res.mime === 'image/jpeg') img = await this.pdf.embedJpg(res.bytes);
        else if (res.mime === 'image/png') img = await this.pdf.embedPng(res.bytes);
        else if (this.convert) {
          const out = await this.convert(res);
          if (out && out[0] === 0x89) img = await this.pdf.embedPng(out);
          else if (out) img = await this.pdf.embedJpg(out);
        }
      } catch {
        img = null;
      }
    }
    if (!img) this.skipped++;
    this.cache.set(src, img);
    return img;
  }
}

async function drawBlock(w: Writer, b: Block, size: number, images: Images) {
  const leading = size * 1.45;
  switch (b.kind) {
    case 'heading': {
      const hs = size * HEADING_SCALE[b.level];
      const lines = w.wrap(b.runs, hs, w.contentWidth, { bold: true });
      w.gap(size * (b.level <= 2 ? 1.1 : 0.8));
      // Keep a heading with at least two lines of what follows.
      w.ensure(lines.length * hs * 1.25 + 2 * leading);
      for (const line of lines) w.drawLine(line, w.left, hs, hs * 1.25);
      w.y -= size * 0.35;
      return;
    }
    case 'paragraph':
    case 'quote': {
      const indent = b.kind === 'quote' ? 16 : 0;
      const lines = w.wrap(b.runs, size, w.contentWidth - indent, { italic: b.kind === 'quote' });
      for (const line of lines) {
        w.ensure(leading);
        if (indent) {
          w.page.drawRectangle({
            x: w.left + 3,
            y: w.y - leading,
            width: 2,
            height: leading,
            color: RULE,
          });
        }
        w.drawLine(line, w.left + indent, size, leading, b.kind === 'quote' ? GREY : rgb(0, 0, 0));
      }
      w.y -= size * 0.55;
      if (w.y < w.bottom) w.newPage();
      return;
    }
    case 'list-item': {
      const indent = 18 * (b.depth + 1);
      const lines = w.wrap(b.runs, size, w.contentWidth - indent);
      lines.forEach((line, i) => {
        w.ensure(leading);
        if (i === 0 && b.marker) {
          const marker = w.clean(b.marker);
          const mw = w.fonts.regular.widthOfTextAtSize(marker, size);
          w.page.drawText(marker, {
            x: w.left + indent - mw - 5,
            y: w.y - size,
            size,
            font: w.fonts.regular,
          });
        }
        w.drawLine(line, w.left + indent, size, leading);
      });
      w.y -= size * 0.25;
      return;
    }
    case 'code': {
      const cs = size * 0.85;
      const cl = cs * 1.35;
      w.gap(size * 0.3);
      for (const raw of b.text.split('\n')) {
        const lines = w.wrap(
          [{ text: raw.replace(/\t/g, '    ') || ' ', code: true }],
          cs / 0.9,
          w.contentWidth - 12,
        );
        for (const line of lines) {
          w.ensure(cl);
          w.page.drawRectangle({
            x: w.left,
            y: w.y - cl,
            width: w.contentWidth,
            height: cl,
            color: LIGHT,
          });
          w.drawLine(line, w.left + 6, cs, cl);
        }
      }
      w.y -= size * 0.6;
      return;
    }
    case 'table':
      w.gap(size * 0.3);
      drawTable(w, b.rows, {
        size: size * 0.85,
        header: b.header,
        repeatHeader: true,
        widths: columnWidths(w, b.rows, size * 0.85, w.contentWidth, { boldFirstRow: b.header }),
      });
      w.y -= size * 0.7;
      return;
    case 'image': {
      const img = await images.get(b.src);
      if (!img) {
        if (b.alt) {
          for (const line of w.wrap([{ text: `[${b.alt}]`, italic: true }], size, w.contentWidth)) {
            w.ensure(leading);
            w.drawLine(line, w.left, size, leading, GREY);
          }
        }
        return;
      }
      // Pixels at 96 dpi, shrunk to fit the text width and most of a page.
      const maxH = (w.height - 2 * w.bottom) * 0.92;
      const scale = Math.min(0.75, w.contentWidth / img.width, maxH / img.height);
      const iw = img.width * scale;
      const ih = img.height * scale;
      w.ensure(ih + 6);
      w.page.drawImage(img, {
        x: w.left + (w.contentWidth - iw) / 2,
        y: w.y - ih - 3,
        width: iw,
        height: ih,
      });
      w.y -= ih + 6 + size * 0.4;
      if (w.y < w.bottom) w.newPage();
      return;
    }
    case 'rule':
      w.gap(size * 0.6);
      w.ensure(size);
      w.page.drawLine({
        start: { x: w.left, y: w.y },
        end: { x: w.left + w.contentWidth, y: w.y },
        thickness: 0.6,
        color: RULE,
      });
      w.y -= size * 0.8;
      return;
  }
}

/** One page per image, the page shaped like the image (comics). */
async function comicToPdf(doc: Doc, opts: DocPdfOptions): Promise<DocPdf> {
  const w = await Writer.create(opts.pageSize);
  const images = new Images(w.doc, doc, opts.convertImage);
  w.doc.removePage(0);
  for (const [i, s] of doc.sections.entries()) {
    if (opts.signal?.aborted) throw new Error('Cancelled');
    for (const b of s.blocks) {
      if (b.kind !== 'image') continue;
      const img = await images.get(b.src);
      if (!img) continue;
      // Long edge = the page size's long edge.
      const long = Math.max(w.width, w.height);
      const scale = long / Math.max(img.width, img.height);
      const page = w.doc.addPage([img.width * scale, img.height * scale]);
      page.drawImage(img, { x: 0, y: 0, width: img.width * scale, height: img.height * scale });
    }
    await opts.onProgress?.((i + 1) / doc.sections.length);
  }
  if (w.doc.getPageCount() === 0) throw new Error('None of the pages could be read.');
  w.doc.setTitle(doc.title);
  w.doc.setCreator('Everything');
  return { doc: w.doc, pages: w.doc.getPageCount(), replaced: 0, skippedImages: images.skipped };
}

/**
 * Lays a Doc out as an A4/Letter PDF: a title, then each section (EPUB chapters start on a new
 * page and become bookmarks; in single-section documents the top headings do).
 */
export async function docToPdf(doc: Doc, opts: DocPdfOptions): Promise<DocPdf> {
  if (doc.kind === 'cbz') return comicToPdf(doc, opts);
  const w = await Writer.create(opts.pageSize);
  const size = BODY_PT[opts.textSize];
  const images = new Images(w.doc, doc, opts.convertImage);
  const multi = doc.sections.length > 1;

  // Title (and author) at the top of the first page.
  const titleLines = w.wrap([{ text: doc.title }], size * 2.2, w.contentWidth, { bold: true });
  const firstBlock = doc.sections[0]?.blocks[0];
  const repeatsTitle =
    firstBlock?.kind === 'heading' && runsText(firstBlock.runs).trim() === doc.title.trim();
  if (!repeatsTitle && doc.kind !== 'text') {
    for (const line of titleLines) w.drawLine(line, w.left, size * 2.2, size * 2.7);
    if (doc.author) {
      for (const line of w.wrap([{ text: doc.author }], size * 1.2, w.contentWidth)) {
        w.drawLine(line, w.left, size * 1.2, size * 1.7, GREY);
      }
    }
    w.y -= size * 1.5;
  }

  for (const [i, section] of doc.sections.entries()) {
    if (opts.signal?.aborted) throw new Error('Cancelled');
    if (multi) {
      if (i > 0 || !w.atTop) w.newPage();
      w.bookmark(section.title);
    }
    for (const block of section.blocks) {
      if (!multi && block.kind === 'heading' && block.level <= 2) {
        w.ensure(size * 5);
        w.bookmark(runsText(block.runs));
      }
      await drawBlock(w, block, size, images);
    }
    await opts.onProgress?.((i + 1) / doc.sections.length);
  }

  const pdf = w.finish(doc.title, doc.author);
  return {
    doc: pdf,
    pages: pdf.getPageCount(),
    replaced: w.replaced,
    skippedImages: images.skipped,
  };
}
