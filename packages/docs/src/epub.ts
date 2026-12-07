/** EPUB 2/3 → Doc: metadata, spine order, chapter titles from the table of contents. */
import type { Element } from 'domhandler';

import {
  attrLocal,
  childrenNamed,
  findAll,
  findFirst,
  imageMime,
  openArchive,
  parseXml,
  resolvePath,
  sniffImage,
  utf8,
  xmlText,
  type Archive,
} from './archive';
import { htmlToBlocks } from './html';
import { DocError, type Doc, type Resource, type Section } from './model';

type ManifestItem = { href: string; type: string; properties: string };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Chapter file → title, from the EPUB 3 nav document or the EPUB 2 NCX. */
function readToc(
  files: Archive,
  manifest: Map<string, ManifestItem>,
  spineToc: string | undefined,
): Map<string, string> {
  const titles = new Map<string, string>();
  const add = (base: string, href: string | undefined, label: string) => {
    const path = href ? resolvePath(base, href) : null;
    if (path && label && !titles.has(path)) titles.set(path, label);
  };

  const nav = [...manifest.values()].find((m) => m.properties.split(/\s+/).includes('nav'));
  const navBytes = nav && files.get(nav.href);
  if (nav && navBytes) {
    const dom = parseXml(utf8(navBytes));
    const tocNav =
      findAll(dom.children, 'nav').find((n) => attrLocal(n, 'type') === 'toc') ??
      findFirst(dom.children, 'nav');
    if (tocNav) {
      for (const a of findAll(tocNav.children, 'a'))
        add(nav.href, a.attribs.href, clean(xmlText(a)));
    }
  }

  const ncx =
    (spineToc && manifest.get(spineToc)) ??
    [...manifest.values()].find((m) => m.type === 'application/x-dtbncx+xml');
  const ncxBytes = ncx && files.get(ncx.href);
  if (ncx && ncxBytes) {
    const dom = parseXml(utf8(ncxBytes));
    for (const point of findAll(dom.children, 'navpoint')) {
      const label = findFirst(point.children, 'navlabel');
      const content = childrenNamed(point, 'content')[0];
      add(ncx.href, content?.attribs.src, clean(label ? xmlText(label) : ''));
    }
  }
  return titles;
}

/**
 * Reads an EPUB. Chapters follow the spine; images are kept when they are inside the book
 * (remote images are dropped). DRM-protected books are refused with a clear message.
 */
export function readEpub(bytes: Uint8Array): Doc {
  const files = openArchive(bytes, 'EPUB');

  const encryption = files.get('META-INF/encryption.xml');
  if (encryption) {
    // Font obfuscation is harmless; any other encryption means DRM.
    const methods = findAll(parseXml(utf8(encryption)).children, 'encryptionmethod').map(
      (m) => m.attribs.Algorithm ?? m.attribs.algorithm ?? '',
    );
    const fontOnly = methods.every((a) =>
      /idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/i.test(a),
    );
    if (!fontOnly) throw new DocError('This book is DRM-protected and can’t be opened.');
  }

  const container = files.get('META-INF/container.xml');
  const rootfile = container && findFirst(parseXml(utf8(container)).children, 'rootfile');
  const opfPath = rootfile?.attribs['full-path'];
  const opfBytes = opfPath && files.get(opfPath);
  if (!opfPath || !opfBytes) throw new DocError('This doesn’t look like a valid EPUB file.');

  const opf = parseXml(utf8(opfBytes));
  const metadata = findFirst(opf.children, 'metadata');
  const title = clean(metadata ? xmlText(findFirst(metadata.children, 'title') ?? metadata) : '');
  const creators = metadata
    ? findAll(metadata.children, 'creator').map((c) => clean(xmlText(c)))
    : [];

  const manifest = new Map<string, ManifestItem>();
  for (const item of findAll(opf.children, 'item')) {
    const href = item.attribs.href && resolvePath(opfPath, item.attribs.href);
    if (!item.attribs.id || !href) continue;
    manifest.set(item.attribs.id, {
      href,
      type: item.attribs['media-type'] ?? '',
      properties: item.attribs.properties ?? '',
    });
  }

  const spine = findFirst(opf.children, 'spine');
  const titles = readToc(files, manifest, spine?.attribs.toc);
  const itemrefs: Element[] = spine ? findAll(spine.children, 'itemref') : [];

  const resources = new Map<string, Resource>();
  const sections: Section[] = [];
  for (const ref of itemrefs) {
    const item = ref.attribs.idref ? manifest.get(ref.attribs.idref) : undefined;
    if (!item || !/html|xml/i.test(item.type)) continue;
    const data = files.get(item.href);
    if (!data) continue;

    const chapter = htmlToBlocks(utf8(data), (src) => {
      const path = resolvePath(item.href, src);
      const img = path ? files.get(path) : undefined;
      if (!path || !img) return null;
      const mime = sniffImage(img) ?? imageMime(path);
      if (!mime) return null;
      if (!resources.has(path)) resources.set(path, { bytes: img, mime });
      return path;
    });
    if (!chapter.blocks.length) continue;
    const firstHeading = chapter.blocks.find((b) => b.kind === 'heading');
    const sectionTitle =
      titles.get(item.href) ??
      (firstHeading && 'runs' in firstHeading
        ? clean(firstHeading.runs.map((r) => r.text).join(''))
        : '') ??
      '';
    sections.push({
      title: sectionTitle || chapter.title || `Section ${sections.length + 1}`,
      blocks: chapter.blocks,
    });
  }
  if (!sections.length) throw new DocError('This book has no readable text.');

  return {
    kind: 'epub',
    title: title || 'Untitled book',
    author: creators.filter(Boolean).join(', ') || undefined,
    sections,
    resources,
  };
}
