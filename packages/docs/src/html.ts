/**
 * HTML/XHTML → blocks. The markup is only read for its structure; nothing is kept as HTML, so
 * scripts, styles, event handlers, iframes, forms and remote URLs are simply dropped.
 */
import { isTag, isText, type ChildNode, type Element } from 'domhandler';
import { parseDocument } from 'htmlparser2';

import { tidyRuns, type Block, type Run } from './model';

/** Maps an `<img src>` to a resource key, or null to drop the image (e.g. remote URLs). */
export type ImageResolver = (src: string) => string | null;

/** Elements whose content is never shown. */
const SKIP = new Set([
  'head',
  'script',
  'style',
  'noscript',
  'template',
  'iframe',
  'object',
  'embed',
  'video',
  'audio',
  'canvas',
  'form',
  'input',
  'button',
  'select',
  'textarea',
  'link',
  'meta',
  'title',
]);

const BOLD = new Set(['b', 'strong', 'th']);
const ITALIC = new Set(['i', 'em', 'cite', 'var', 'dfn']);
const CODE = new Set(['code', 'kbd', 'samp', 'tt']);
const HEADINGS: Record<string, 1 | 2 | 3 | 4 | 5 | 6> = {
  h1: 1,
  h2: 2,
  h3: 3,
  h4: 4,
  h5: 5,
  h6: 6,
};
/** Elements that end the current paragraph. */
const BREAKS = new Set([
  'p',
  'div',
  'section',
  'article',
  'header',
  'footer',
  'main',
  'aside',
  'nav',
  'figure',
  'figcaption',
  'caption',
  'dl',
  'dt',
  'dd',
  'address',
  'center',
  'body',
  'html',
  'br',
]);

type Style = { bold: boolean; italic: boolean; code: boolean };
type Pending = { kind: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6 } | { kind: 'li'; marker: string };

/** The text inside a node, whitespace as in the source. */
export function textOf(node: ChildNode): string {
  if (isText(node)) return node.data;
  if (isTag(node)) {
    if (SKIP.has(node.name)) return '';
    if (node.name === 'br') return '\n';
    return node.children.map(textOf).join('');
  }
  return '';
}

const attr = (el: Element, ...names: string[]) => {
  for (const n of names) {
    const v = el.attribs[n];
    if (v) return v;
  }
  return '';
};

/** Lower-case roman numerals for "i." markers. */
function roman(n: number): string {
  const table: [number, string][] = [
    [1000, 'm'],
    [900, 'cm'],
    [500, 'd'],
    [400, 'cd'],
    [100, 'c'],
    [90, 'xc'],
    [50, 'l'],
    [40, 'xl'],
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ];
  let out = '';
  for (const [v, s] of table) {
    while (n >= v) {
      out += s;
      n -= v;
    }
  }
  return out;
}

function listMarker(type: string, n: number): string {
  switch (type) {
    case 'a':
      return `${String.fromCharCode(96 + (((n - 1) % 26) + 1))}.`;
    case 'A':
      return `${String.fromCharCode(64 + (((n - 1) % 26) + 1))}.`;
    case 'i':
      return `${roman(n)}.`;
    case 'I':
      return `${roman(n).toUpperCase()}.`;
    default:
      return `${n}.`;
  }
}

class Builder {
  blocks: Block[] = [];
  private runs: Run[] = [];
  private pending: Pending | null = null;
  private quote = 0;
  private lists: { ordered: boolean; n: number; type: string }[] = [];

  constructor(private resolveImage: ImageResolver) {}

  /** Ends the current paragraph (or heading / list item) and emits it. */
  flush() {
    const runs = tidyRuns(this.runs);
    this.runs = [];
    if (!runs.length) return;
    const p = this.pending;
    if (p?.kind === 'heading') this.blocks.push({ kind: 'heading', level: p.level, runs });
    else if (p?.kind === 'li') {
      this.blocks.push({
        kind: 'list-item',
        depth: Math.max(0, this.lists.length - 1),
        marker: p.marker,
        runs,
      });
      // More paragraphs in the same item line up under it, without a second marker.
      this.pending = { kind: 'li', marker: '' };
    } else if (this.quote > 0) this.blocks.push({ kind: 'quote', runs });
    else this.blocks.push({ kind: 'paragraph', runs });
  }

  walk(nodes: readonly ChildNode[], style: Style) {
    for (const node of nodes) {
      if (isText(node)) {
        this.runs.push({ text: node.data, ...style });
        continue;
      }
      if (!isTag(node)) continue;
      const name = node.name.toLowerCase().replace(/^.*:/, ''); // svg:image → image
      if (SKIP.has(name)) continue;

      const heading = HEADINGS[name];
      if (heading) {
        this.flush();
        const outer = this.pending;
        this.pending = { kind: 'heading', level: heading };
        this.walk(node.children, style);
        this.flush();
        this.pending = outer;
        continue;
      }

      switch (name) {
        case 'img':
        case 'image': {
          const src = attr(node, 'src', 'href', 'xlink:href');
          const key = src ? this.resolveImage(src) : null;
          if (key) {
            this.flush();
            this.blocks.push({ kind: 'image', src: key, alt: attr(node, 'alt').trim() });
          } else {
            const alt = attr(node, 'alt').trim();
            if (alt) this.runs.push({ text: alt, ...style });
          }
          continue;
        }
        case 'svg':
          // Only an EPUB cover's <image> inside an <svg> is worth keeping.
          this.walk(
            node.children.filter((c) => isTag(c) && /(^|:)image$/i.test(c.name)),
            style,
          );
          continue;
        case 'hr':
          this.flush();
          this.blocks.push({ kind: 'rule' });
          continue;
        case 'pre': {
          this.flush();
          const text = textOf(node).replace(/^\n/, '').replace(/\s+$/, '');
          if (text) this.blocks.push({ kind: 'code', text });
          continue;
        }
        case 'table':
          this.flush();
          this.table(node);
          continue;
        case 'blockquote':
          this.flush();
          this.quote++;
          this.walk(node.children, style);
          this.flush();
          this.quote--;
          continue;
        case 'ul':
        case 'ol': {
          this.flush();
          const start = Number.parseInt(attr(node, 'start'), 10);
          this.lists.push({
            ordered: name === 'ol',
            n: Number.isFinite(start) ? start - 1 : 0,
            type: attr(node, 'type'),
          });
          const outer = this.pending;
          this.pending = null;
          this.walk(node.children, style);
          this.flush();
          this.pending = outer?.kind === 'li' ? { kind: 'li', marker: '' } : outer;
          this.lists.pop();
          continue;
        }
        case 'li': {
          this.flush();
          const list = this.lists[this.lists.length - 1];
          let marker = '•';
          if (list?.ordered) {
            const value = Number.parseInt(attr(node, 'value'), 10);
            list.n = Number.isFinite(value) ? value : list.n + 1;
            marker = listMarker(list.type, list.n);
          } else if (!list) {
            this.lists.push({ ordered: false, n: 0, type: '' }); // stray <li>
          }
          const outer = this.pending;
          this.pending = { kind: 'li', marker };
          this.walk(node.children, style);
          this.flush();
          this.pending = outer;
          if (!list) this.lists.pop();
          continue;
        }
      }

      if (BREAKS.has(name)) {
        this.flush();
        this.walk(node.children, style);
        this.flush();
        continue;
      }
      this.walk(node.children, {
        bold: style.bold || BOLD.has(name),
        italic: style.italic || ITALIC.has(name),
        code: style.code || CODE.has(name),
      });
    }
  }

  private table(table: Element) {
    const rows: string[][] = [];
    let header = false;
    const visit = (nodes: readonly ChildNode[], inHead: boolean) => {
      for (const n of nodes) {
        if (!isTag(n)) continue;
        const name = n.name.toLowerCase();
        if (name === 'thead') visit(n.children, true);
        else if (name === 'tbody' || name === 'tfoot') visit(n.children, false);
        else if (name === 'tr') {
          const cells = n.children.filter(
            (c): c is Element => isTag(c) && (c.name === 'td' || c.name === 'th'),
          );
          if (!cells.length) continue;
          if (rows.length === 0 && (inHead || cells.every((c) => c.name === 'th'))) header = true;
          rows.push(cells.map((c) => textOf(c).replace(/\s+/g, ' ').trim()));
        }
      }
    };
    visit(table.children, false);
    if (rows.length) this.blocks.push({ kind: 'table', rows, header });
  }
}

export type HtmlDoc = { title: string; blocks: Block[] };

/**
 * Reads HTML or XHTML into blocks. `resolveImage` decides which images to keep; by default
 * every image is dropped (an HTML file on its own has nowhere safe to load them from).
 */
export function htmlToBlocks(html: string, resolveImage: ImageResolver = () => null): HtmlDoc {
  const dom = parseDocument(html, { decodeEntities: true, lowerCaseTags: true });
  const builder = new Builder(resolveImage);
  builder.walk(dom.children, { bold: false, italic: false, code: false });
  builder.flush();

  let title = '';
  const findTitle = (nodes: readonly ChildNode[]): boolean => {
    for (const n of nodes) {
      if (!isTag(n)) continue;
      if (n.name === 'title') {
        title = n.children.map(textOf).join('').replace(/\s+/g, ' ').trim();
        return true;
      }
      if (findTitle(n.children)) return true;
    }
    return false;
  };
  findTitle(dom.children);
  return { title, blocks: builder.blocks };
}
