/**
 * Word (.docx) → Doc. Reads paragraphs, headings (by style), bold/italic, bullet and numbered
 * lists, tables and embedded pictures. Page layout, fonts, colours, headers/footers and
 * comments are not kept.
 */
import { isTag, type ChildNode, type Element } from 'domhandler';

import {
  attrLocal,
  childrenNamed,
  findAll,
  findFirst,
  imageMime,
  localName,
  openArchive,
  parseXml,
  resolvePath,
  sniffImage,
  utf8,
  xmlText,
  type Archive,
} from './archive';
import { DocError, tidyRuns, type Block, type Doc, type Resource, type Run } from './model';

const child = (el: Element | undefined, name: string) =>
  el ? childrenNamed(el, name)[0] : undefined;
const val = (el: Element | undefined) => (el ? attrLocal(el, 'val') : undefined);
/** `<w:b/>` and `<w:b w:val="true"/>` are on; `w:val="0"`/`"false"` is off. */
const isOn = (el: Element | undefined) => !!el && !/^(0|false|none)$/i.test(val(el) ?? '');

type Level = { format: string; text: string; start: number };

/** numId → ilvl → format, from word/numbering.xml. */
function readNumbering(files: Archive): Map<string, Level[]> {
  const out = new Map<string, Level[]>();
  const data = files.get('word/numbering.xml');
  if (!data) return out;
  const dom = parseXml(utf8(data));
  const abstract = new Map<string, Level[]>();
  for (const a of findAll(dom.children, 'abstractnum')) {
    const levels: Level[] = [];
    for (const lvl of childrenNamed(a, 'lvl')) {
      const i = Number(attrLocal(lvl, 'ilvl') ?? 0);
      levels[i] = {
        format: val(child(lvl, 'numfmt')) ?? 'decimal',
        text: val(child(lvl, 'lvltext')) ?? '',
        start: Number(val(child(lvl, 'start')) ?? 1),
      };
    }
    const id = attrLocal(a, 'abstractnumid');
    if (id) abstract.set(id, levels);
  }
  for (const num of findAll(dom.children, 'num')) {
    const id = attrLocal(num, 'numid');
    const levels = abstract.get(val(child(num, 'abstractnumid')) ?? '');
    if (id && levels) out.set(id, levels);
  }
  return out;
}

/** styleId → heading level (1–6), "title", "quote" or "code". */
function readStyles(files: Archive): Map<string, number | 'title' | 'quote' | 'code'> {
  const out = new Map<string, number | 'title' | 'quote' | 'code'>();
  const data = files.get('word/styles.xml');
  if (!data) return out;
  for (const s of findAll(parseXml(utf8(data)).children, 'style')) {
    const id = attrLocal(s, 'styleid');
    const name = (val(child(s, 'name')) ?? id ?? '').toLowerCase();
    if (!id) continue;
    const heading = /^heading\s*([1-6])$/.exec(name);
    const outline = val(child(child(s, 'ppr'), 'outlinelvl'));
    if (heading) out.set(id, Number(heading[1]));
    else if (name === 'title') out.set(id, 'title');
    else if (/quote/.test(name)) out.set(id, 'quote');
    else if (/code|source|preformatted/.test(name)) out.set(id, 'code');
    else if (outline && Number(outline) < 6) out.set(id, Number(outline) + 1);
  }
  return out;
}

function roman(n: number): string {
  const t: [number, string][] = [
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
  let s = '';
  for (const [v, r] of t)
    while (n >= v) {
      s += r;
      n -= v;
    }
  return s;
}

function formatNumber(format: string, n: number): string {
  switch (format) {
    case 'lowerLetter':
      return String.fromCharCode(96 + (((n - 1) % 26) + 1));
    case 'upperLetter':
      return String.fromCharCode(64 + (((n - 1) % 26) + 1));
    case 'lowerRoman':
      return roman(n);
    case 'upperRoman':
      return roman(n).toUpperCase();
    default:
      return String(n);
  }
}

/** Reads a .docx file. `fallbackTitle` (usually the file name) is used when it has none. */
export function readDocx(bytes: Uint8Array, fallbackTitle = 'Document'): Doc {
  const files = openArchive(bytes, 'Word document');
  const main = files.get('word/document.xml');
  if (!main) throw new DocError('This doesn’t look like a Word (.docx) file.');

  const rels = new Map<string, string>();
  const relData = files.get('word/_rels/document.xml.rels');
  if (relData) {
    for (const r of findAll(parseXml(utf8(relData)).children, 'relationship')) {
      if (r.attribs.TargetMode === 'External') continue;
      const target = r.attribs.Target && resolvePath('word/document.xml', r.attribs.Target);
      if (r.attribs.Id && target) rels.set(r.attribs.Id, target);
    }
  }
  const numbering = readNumbering(files);
  const styles = readStyles(files);
  const counters = new Map<string, number[]>();
  const resources = new Map<string, Resource>();
  const blocks: Block[] = [];
  let docTitle = '';

  const image = (relId: string | undefined): string | null => {
    const path = relId ? rels.get(relId) : undefined;
    const data = path ? files.get(path) : undefined;
    if (!path || !data) return null;
    const mime = sniffImage(data) ?? imageMime(path);
    if (!mime) return null;
    resources.set(path, { bytes: data, mime });
    return path;
  };

  /** Runs and pictures in a paragraph, in order. */
  const readInline = (nodes: readonly ChildNode[], runs: Run[], pics: string[]) => {
    for (const n of nodes) {
      if (!isTag(n)) continue;
      const name = localName(n);
      if (name === 'r') {
        const rpr = child(n, 'rpr');
        const style: Pick<Run, 'bold' | 'italic'> = {};
        if (isOn(child(rpr, 'b'))) style.bold = true;
        if (isOn(child(rpr, 'i'))) style.italic = true;
        for (const c of n.children) {
          if (!isTag(c)) continue;
          const cn = localName(c);
          if (cn === 't') runs.push({ text: xmlText(c), ...style });
          else if (cn === 'tab') runs.push({ text: ' ', ...style });
          else if (cn === 'br' || cn === 'cr') runs.push({ text: ' ', ...style });
          else if (cn === 'drawing' || cn === 'pict') {
            for (const blip of [
              ...findAll(c.children, 'blip'),
              ...findAll(c.children, 'imagedata'),
            ]) {
              const key = image(attrLocal(blip, 'embed') ?? attrLocal(blip, 'id'));
              if (key) pics.push(key);
            }
          }
        }
      } else if (
        name === 'hyperlink' ||
        name === 'ins' ||
        name === 'smarttag' ||
        name === 'sdtcontent'
      ) {
        readInline(n.children, runs, pics);
      } else if (name === 'sdt') {
        readInline(child(n, 'sdtcontent')?.children ?? [], runs, pics);
      }
      // w:del (deleted text), w:proofErr, bookmarks etc. are skipped.
    }
  };

  const paragraph = (p: Element) => {
    const ppr = child(p, 'ppr');
    const styleId = val(child(ppr, 'pstyle'));
    const kind = styleId ? styles.get(styleId) : undefined;
    const runs: Run[] = [];
    const pics: string[] = [];
    readInline(p.children, runs, pics);
    const tidy = tidyRuns(runs);

    if (tidy.length) {
      const numPr = child(ppr, 'numpr');
      const numId = val(child(numPr, 'numid'));
      const levels = numId ? numbering.get(numId) : undefined;
      if (kind === 'title') {
        if (!docTitle) docTitle = tidy.map((r) => r.text).join('');
        blocks.push({ kind: 'heading', level: 1, runs: tidy });
      } else if (typeof kind === 'number') {
        blocks.push({ kind: 'heading', level: Math.min(6, kind) as 1, runs: tidy });
      } else if (numId && levels && numId !== '0') {
        const ilvl = Math.min(8, Number(val(child(numPr, 'ilvl')) ?? 0));
        const lvl = levels[ilvl] ?? { format: 'bullet', text: '', start: 1 };
        const count = counters.get(numId) ?? [];
        count[ilvl] = (count[ilvl] ?? lvl.start - 1) + 1;
        count.length = ilvl + 1; // deeper levels restart
        counters.set(numId, count);
        const marker =
          lvl.format === 'bullet' || lvl.format === 'none'
            ? '•'
            : lvl.text.replace(/%(\d)/g, (_, d: string) =>
                formatNumber(levels[Number(d) - 1]?.format ?? 'decimal', count[Number(d) - 1] ?? 1),
              ) || `${count[ilvl]}.`;
        blocks.push({ kind: 'list-item', depth: ilvl, marker, runs: tidy });
      } else if (kind === 'quote') {
        blocks.push({ kind: 'quote', runs: tidy });
      } else if (kind === 'code') {
        blocks.push({ kind: 'code', text: tidy.map((r) => r.text).join('') });
      } else {
        blocks.push({ kind: 'paragraph', runs: tidy });
      }
    }
    for (const src of pics) blocks.push({ kind: 'image', src, alt: '' });
  };

  const table = (tbl: Element) => {
    const rows: string[][] = [];
    for (const tr of childrenNamed(tbl, 'tr')) {
      rows.push(
        childrenNamed(tr, 'tc').map((tc) =>
          findAll(tc.children, 'p')
            .map((p) => {
              const runs: Run[] = [];
              readInline(p.children, runs, []);
              return tidyRuns(runs)
                .map((r) => r.text)
                .join('');
            })
            .filter(Boolean)
            .join(' '),
        ),
      );
    }
    if (rows.length) blocks.push({ kind: 'table', rows, header: rows.length > 1 });
  };

  const body = findFirst(parseXml(utf8(main)).children, 'body');
  const walk = (nodes: readonly ChildNode[]) => {
    for (const n of nodes) {
      if (!isTag(n)) continue;
      const name = localName(n);
      if (name === 'p') paragraph(n);
      else if (name === 'tbl') table(n);
      else if (name === 'sdt') walk(child(n, 'sdtcontent')?.children ?? []);
    }
  };
  walk(body?.children ?? []);

  const core = files.get('docProps/core.xml');
  const coreDom = core ? parseXml(utf8(core)) : null;
  const coreTitle = coreDom ? xmlText(findFirst(coreDom.children, 'title') ?? coreDom).trim() : '';
  const creator = coreDom ? xmlText(findFirst(coreDom.children, 'creator') ?? coreDom).trim() : '';

  return {
    kind: 'docx',
    title:
      (coreDom && findFirst(coreDom.children, 'title') ? coreTitle : '') ||
      docTitle ||
      fallbackTitle,
    author: coreDom && findFirst(coreDom.children, 'creator') ? creator || undefined : undefined,
    sections: [{ title: '', blocks }],
    resources,
  };
}
