/**
 * A small page writer on pdf-lib: a cursor that moves down the page, wraps styled text, adds
 * pages as needed and draws "n / total" footers at the end. Uses the 14 standard PDF fonts, so
 * text is limited to Latin (WinAnsi); anything else becomes "?" and is counted.
 */
import {
  PDFDocument,
  PDFHexString,
  PDFName,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFPage,
  type PDFRef,
} from '@everything/pdf';
import { sanitize } from '@everything/pdf/text-to-pdf';

import type { Run } from '../model';

export type PageSize = 'a4' | 'letter';
export type Orientation = 'portrait' | 'landscape';
export type TextSize = 'small' | 'medium' | 'large';

const PAGES: Record<PageSize, [number, number]> = { a4: [595.28, 841.89], letter: [612, 792] };
export const BODY_PT: Record<TextSize, number> = { small: 9.5, medium: 11, large: 13 };
export const MARGIN = 50;
const FOOTER_PT = 8;
export const GREY = rgb(0.4, 0.4, 0.4);
export const LIGHT = rgb(0.93, 0.93, 0.93);
export const RULE = rgb(0.75, 0.75, 0.75);

export type Fonts = {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
  mono: PDFFont;
};

/** One drawn piece of text on a line. */
type Piece = { text: string; font: PDFFont; size: number; width: number };
export type Line = { pieces: Piece[]; width: number };

export type Bookmark = { title: string; page: PDFRef; y: number };

export class Writer {
  readonly doc: PDFDocument;
  readonly fonts: Fonts;
  readonly width: number;
  readonly height: number;
  page!: PDFPage;
  /** Top of the free space on the current page (PDF y grows upwards). */
  y = 0;
  /** Characters the fonts couldn't draw. */
  replaced = 0;
  readonly bookmarks: Bookmark[] = [];
  private supported: Set<number>;

  private constructor(doc: PDFDocument, fonts: Fonts, size: [number, number]) {
    this.doc = doc;
    this.fonts = fonts;
    [this.width, this.height] = size;
    this.supported = new Set(fonts.regular.getCharacterSet());
  }

  static async create(pageSize: PageSize, orientation: Orientation = 'portrait') {
    const doc = await PDFDocument.create();
    const fonts: Fonts = {
      regular: await doc.embedFont(StandardFonts.Helvetica),
      bold: await doc.embedFont(StandardFonts.HelveticaBold),
      italic: await doc.embedFont(StandardFonts.HelveticaOblique),
      boldItalic: await doc.embedFont(StandardFonts.HelveticaBoldOblique),
      mono: await doc.embedFont(StandardFonts.Courier),
    };
    const [w, h] = PAGES[pageSize];
    const w2 = new Writer(doc, fonts, orientation === 'landscape' ? [h, w] : [w, h]);
    w2.newPage();
    return w2;
  }

  get left() {
    return MARGIN;
  }
  get contentWidth() {
    return this.width - 2 * MARGIN;
  }
  get bottom() {
    return MARGIN;
  }
  /** Free height left on this page. */
  get room() {
    return this.y - this.bottom;
  }
  /** True when nothing has been drawn on this page yet. */
  get atTop() {
    return this.y >= this.height - MARGIN - 0.01;
  }

  newPage() {
    this.page = this.doc.addPage([this.width, this.height]);
    this.y = this.height - MARGIN;
  }

  /** Starts a new page unless `h` points still fit. */
  ensure(h: number) {
    if (h > this.room && !this.atTop) this.newPage();
  }

  /** Moves down by `h`, but never leaves blank space at the top of a page. */
  gap(h: number) {
    if (this.atTop) return;
    if (h >= this.room) this.newPage();
    else this.y -= h;
  }

  /** Text with characters the font can't draw replaced by "?" (counted in `replaced`). */
  clean(text: string): string {
    const { text: out, replaced } = sanitize(text, this.supported);
    this.replaced += replaced;
    return out;
  }

  fontFor(run: Pick<Run, 'bold' | 'italic' | 'code'>, forceBold = false): PDFFont {
    if (run.code) return this.fonts.mono;
    const bold = forceBold || run.bold;
    if (bold && run.italic) return this.fonts.boldItalic;
    if (bold) return this.fonts.bold;
    if (run.italic) return this.fonts.italic;
    return this.fonts.regular;
  }

  /**
   * Greedy word wrap of styled runs into lines no wider than `maxWidth`. Words wider than a
   * line are broken by character.
   */
  wrap(
    runs: readonly Run[],
    size: number,
    maxWidth: number,
    opts: { bold?: boolean; italic?: boolean } = {},
  ): Line[] {
    const lines: Line[] = [];
    let line: Line = { pieces: [], width: 0 };
    const push = () => {
      // Trailing spaces don't count towards the line.
      const last = line.pieces[line.pieces.length - 1];
      if (last && last.text.endsWith(' ')) {
        const trimmed = last.text.trimEnd();
        line.width -= last.width - last.font.widthOfTextAtSize(trimmed, last.size);
        last.text = trimmed;
        last.width = last.font.widthOfTextAtSize(trimmed, last.size);
      }
      lines.push(line);
      line = { pieces: [], width: 0 };
    };
    const add = (text: string, font: PDFFont, s: number) => {
      const width = font.widthOfTextAtSize(text, s);
      const last = line.pieces[line.pieces.length - 1];
      if (last && last.font === font && last.size === s) {
        last.text += text;
        last.width += width;
      } else line.pieces.push({ text, font, size: s, width });
      line.width += width;
    };

    for (const run of runs) {
      const font = this.fontFor({ ...run, italic: run.italic || opts.italic }, opts.bold);
      const s = run.code ? size * 0.9 : size;
      const text = this.clean(run.text);
      for (const token of text.match(/\S+\s*|\s+/g) ?? []) {
        const w = font.widthOfTextAtSize(token.trimEnd(), s);
        if (line.width + w <= maxWidth) {
          add(token, font, s);
          continue;
        }
        if (line.pieces.length) push();
        const word = token.replace(/^\s+/, '');
        if (font.widthOfTextAtSize(word.trimEnd(), s) <= maxWidth) {
          add(word, font, s);
          continue;
        }
        for (const ch of word) {
          const cw = font.widthOfTextAtSize(ch, s);
          if (line.width + cw > maxWidth && line.pieces.length) push();
          add(ch, font, s);
        }
      }
    }
    if (line.pieces.length) push();
    return lines;
  }

  /** Draws one wrapped line with its baseline `size` below the cursor, then moves down. */
  drawLine(line: Line, x: number, size: number, leading: number, color = rgb(0, 0, 0)) {
    let cx = x;
    const baseline = this.y - size;
    for (const p of line.pieces) {
      if (p.text)
        this.page.drawText(p.text, { x: cx, y: baseline, size: p.size, font: p.font, color });
      cx += p.width;
    }
    this.y -= leading;
  }

  /** Remembers the current spot as a bookmark (the PDF's outline / table of contents). */
  bookmark(title: string) {
    this.bookmarks.push({ title, page: this.page.ref, y: Math.min(this.height, this.y + 4) });
  }

  /** Adds page-number footers and the outline, sets the title, and returns the document. */
  finish(title: string, author?: string): PDFDocument {
    const pages = this.doc.getPages();
    const total = pages.length;
    for (const [i, page] of pages.entries()) {
      const label = `${i + 1} / ${total}`;
      const w = this.fonts.regular.widthOfTextAtSize(label, FOOTER_PT);
      page.drawText(label, {
        x: (this.width - w) / 2,
        y: MARGIN / 2,
        size: FOOTER_PT,
        font: this.fonts.regular,
        color: GREY,
      });
    }
    if (title) this.doc.setTitle(title);
    if (author) this.doc.setAuthor(author);
    this.doc.setCreator('Everything');
    this.doc.setProducer('Everything');
    this.writeOutline();
    return this.doc;
  }

  /** A flat outline (bookmarks panel) pointing at each recorded spot. */
  private writeOutline() {
    const marks = this.bookmarks.filter((b) => b.title.trim());
    if (!marks.length) return;
    const ctx = this.doc.context;
    const rootRef = ctx.nextRef();
    const refs = marks.map(() => ctx.nextRef());
    marks.forEach((m, i) => {
      const item = ctx.obj({
        Title: PDFHexString.fromText(m.title.slice(0, 200)),
        Parent: rootRef,
        Dest: ctx.obj([m.page, 'XYZ', null, m.y, null]),
      });
      if (i > 0) item.set(PDFName.of('Prev'), refs[i - 1]);
      if (i < refs.length - 1) item.set(PDFName.of('Next'), refs[i + 1]);
      ctx.assign(refs[i], item);
    });
    ctx.assign(
      rootRef,
      ctx.obj({
        Type: 'Outlines',
        First: refs[0],
        Last: refs[refs.length - 1],
        Count: refs.length,
      }),
    );
    this.doc.catalog.set(PDFName.of('Outlines'), rootRef);
    this.doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
  }
}
