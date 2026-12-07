/** The single-file formats: Markdown, HTML, plain text and comic archives (CBZ). */
import { marked } from 'marked';

import { imageMime, openArchive, sniffImage, utf8 } from './archive';
import { htmlToBlocks } from './html';
import { DocError, plain, type Block, type Doc, type Resource } from './model';

const firstHeading = (blocks: readonly Block[]) => {
  const h = blocks.find((b) => b.kind === 'heading');
  return h && 'runs' in h ? h.runs.map((r) => r.text).join('') : '';
};

/**
 * Markdown (GitHub flavour) → Doc. Raw HTML inside the Markdown is read like any HTML: only its
 * structure is kept. Images are dropped, since a Markdown file can only point at other files.
 */
export function readMarkdown(text: string, fallbackTitle = 'Document'): Doc {
  const html = marked.parse(text, { async: false, gfm: true });
  const { blocks } = htmlToBlocks(html);
  return {
    kind: 'markdown',
    title: firstHeading(blocks) || fallbackTitle,
    sections: [{ title: '', blocks }],
    resources: new Map(),
  };
}

/** An .html file → Doc. Scripts, styles and remote images are dropped. */
export function readHtml(text: string, fallbackTitle = 'Document'): Doc {
  const { title, blocks } = htmlToBlocks(text);
  return {
    kind: 'html',
    title: title || firstHeading(blocks) || fallbackTitle,
    sections: [{ title: '', blocks }],
    resources: new Map(),
  };
}

/** Plain text → one paragraph per line (blank lines kept as breaks between paragraphs). */
export function readText(text: string, fallbackTitle = 'Document'): Doc {
  const blocks: Block[] = [];
  for (const para of text.replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const lines = para.split('\n');
    for (const line of lines) {
      if (line.trim()) blocks.push({ kind: 'paragraph', runs: plain(line.replace(/\t/g, '    ')) });
    }
  }
  return {
    kind: 'text',
    title: fallbackTitle,
    sections: [{ title: '', blocks }],
    resources: new Map(),
  };
}

/** Natural sort, so "page2" comes before "page10". */
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** A comic archive (.cbz: a zip of page images) → one section per page, in name order. */
export function readCbz(bytes: Uint8Array, fallbackTitle = 'Comic'): Doc {
  const files = openArchive(bytes, 'comic');
  const pages = [...files.keys()]
    .filter((name) => !/(^|\/)(__MACOSX|\.)/.test(name) && imageMime(name))
    .sort(collator.compare);
  const resources = new Map<string, Resource>();
  for (const name of pages) {
    const data = files.get(name)!;
    const mime = sniffImage(data) ?? imageMime(name)!;
    resources.set(name, { bytes: data, mime });
  }
  if (!pages.length) throw new DocError('This comic has no pages.');
  return {
    kind: 'cbz',
    title: fallbackTitle,
    sections: pages.map((src, i) => ({
      title: `Page ${i + 1}`,
      blocks: [{ kind: 'image', src, alt: `Page ${i + 1}` }],
    })),
    resources,
  };
}

export const decodeText = (bytes: Uint8Array) => utf8(bytes).replace(/^\uFEFF/, '');
