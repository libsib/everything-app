/** Reading the zip containers EPUB, DOCX and CBZ files are, plus small XML helpers. */
import { isTag, type ChildNode, type Element } from 'domhandler';
import { unzipSync } from 'fflate';
import { parseDocument } from 'htmlparser2';

import { DocError } from './model';

/** Uncompressed size we are willing to hold in memory for one document. */
export const MAX_UNZIPPED_BYTES = 512 * 1024 * 1024;

export type Archive = Map<string, Uint8Array>;

/** Unzips `bytes`, refusing zip bombs. Entry names are kept as stored ("OEBPS/ch1.xhtml"). */
export function openArchive(bytes: Uint8Array, what: string): Archive {
  let total = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        if (f.name.endsWith('/')) return false;
        total += f.originalSize;
        if (total > MAX_UNZIPPED_BYTES) throw new DocError(`This ${what} is too large to open.`);
        return true;
      },
    });
  } catch (e) {
    if (e instanceof DocError) throw e;
    throw new DocError(`This doesn’t look like a valid ${what} file.`);
  }
  return new Map(Object.entries(files));
}

/** Resolves `href` against the folder of `base` ("OEBPS/text/ch1.xhtml"), zip-style. */
export function resolvePath(base: string, href: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) return null; // remote, data:, …
  let path = href.split('#')[0].split('?')[0];
  if (!path) return null;
  try {
    path = decodeURIComponent(path);
  } catch {
    // Keep the raw name when it isn't valid percent-encoding.
  }
  const parts = path.startsWith('/') ? [] : base.split('/').slice(0, -1);
  for (const seg of path.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

const decoder = new TextDecoder('utf-8');
export const utf8 = (bytes: Uint8Array) => decoder.decode(bytes);

export function parseXml(text: string) {
  return parseDocument(text, { xmlMode: true, decodeEntities: true });
}

/** Local element name without its namespace prefix ("dc:title" → "title"). */
export const localName = (el: Element) => el.name.replace(/^.*:/, '').toLowerCase();

/** Every element under `nodes` (depth first) with local name `name`. */
export function findAll(nodes: readonly ChildNode[], name: string): Element[] {
  const out: Element[] = [];
  const visit = (list: readonly ChildNode[]) => {
    for (const n of list) {
      if (!isTag(n)) continue;
      if (localName(n) === name) out.push(n);
      visit(n.children);
    }
  };
  visit(nodes);
  return out;
}

export const findFirst = (nodes: readonly ChildNode[], name: string): Element | undefined =>
  findAll(nodes, name)[0];

/** Child elements of `el` (not deeper) with local name `name`. */
export const childrenNamed = (el: Element, name: string): Element[] =>
  el.children.filter((c): c is Element => isTag(c) && localName(c) === name);

/** Text content of an XML element. */
export function xmlText(node: ChildNode): string {
  if (node.type === 'text') return (node as unknown as { data: string }).data;
  if (isTag(node)) return node.children.map(xmlText).join('');
  return '';
}

/** Attribute by local name, so "xlink:href" and "href" both match "href". */
export function attrLocal(el: Element, name: string): string | undefined {
  for (const [k, v] of Object.entries(el.attribs)) {
    if (k.replace(/^.*:/, '').toLowerCase() === name) return v;
  }
  return undefined;
}

const IMAGE_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
};

/** Image mime type from a file name, or null for anything that isn't an image. */
export function imageMime(name: string): string | null {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return IMAGE_MIME[ext] ?? null;
}

/** Image mime type from the first bytes (JPEG, PNG, GIF, WebP), or null. */
export function sniffImage(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return 'image/webp';
  return null;
}
