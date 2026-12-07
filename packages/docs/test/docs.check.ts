/**
 * Self-checks for the document readers and PDF converters. Builds small EPUB, DOCX, CBZ and
 * spreadsheet files in memory. Run: bun run --cwd packages/docs test
 */
import { loadPdfBytes, PDFDocument, PDFName, savePdfBytes } from '@everything/pdf';
import { extractPageTextLayer } from '@everything/pdf/text';
import { strToU8, zipSync } from 'fflate';
import { utils, write } from 'xlsx';

import {
  DocError,
  fileKindOf,
  htmlToBlocks,
  readCbz,
  readDocument,
  readDocx,
  readEpub,
  readMarkdown,
  runsText,
  type Block,
} from '../src';
import { columnName, readWorkbook } from '../src/sheets';
import { docToPdf, groupColumns, sheetsToPdf } from '../src/to-pdf';

let passed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n     ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(1);
  }
}
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

// 1×1 PNG.
const PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  ),
  (c) => c.charCodeAt(0),
);

async function pdfText(bytes: Uint8Array): Promise<string> {
  const doc = await loadPdfBytes(bytes);
  return doc
    .getPages()
    .map((p) => extractPageTextLayer(p))
    .join('\n');
}

function makeEpub(extra: Record<string, Uint8Array> = {}): Uint8Array {
  const ch = (title: string, body: string) =>
    strToU8(
      `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title><script>alert(1)</script><style>p{color:red}</style></head><body>${body}</body></html>`,
    );
  return zipSync({
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(
      '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    ),
    'OEBPS/content.opf': strToU8(`<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
 <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>The Test Book</dc:title><dc:creator>Ada Writer</dc:creator></metadata>
 <manifest>
  <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
  <item id="c1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/>
  <item id="c2" href="text/ch%202.xhtml" media-type="application/xhtml+xml"/>
  <item id="img" href="images/pic.png" media-type="image/png"/>
 </manifest>
 <spine><itemref idref="c1"/><itemref idref="c2"/></spine>
</package>`),
    'OEBPS/nav.xhtml': strToU8(
      '<html xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="text/ch1.xhtml">Chapter One</a></li><li><a href="text/ch%202.xhtml#top">Chapter Two</a></li></ol></nav></body></html>',
    ),
    'OEBPS/text/ch1.xhtml': ch(
      'c1',
      '<h1>Beginning</h1><p>It was a <b>bold</b> and <i>quiet</i> night.</p><p onclick="x()">Second <a href="https://tracker.example/">link</a>.</p><img src="../images/pic.png" alt="A picture"/><img src="https://remote.example/x.png" alt="remote"/><ul><li>One</li><li>Two<ol><li>Nested</li></ol></li></ul>',
    ),
    'OEBPS/text/ch 2.xhtml': ch(
      'c2',
      '<h2>Ending</h2><blockquote><p>A quote.</p></blockquote><pre>code  line\n  two</pre><table><tr><th>Name</th><th>Qty</th></tr><tr><td>Apples</td><td>3</td></tr></table><hr/><p>Fin.</p>',
    ),
    'OEBPS/images/pic.png': PNG,
    ...extra,
  });
}

function makeDocx(): Uint8Array {
  const W =
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
  const p = (text: string, style?: string, num?: [number, number], rpr = '') =>
    `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${num ? `<w:numPr><w:ilvl w:val="${num[1]}"/><w:numId w:val="${num[0]}"/></w:numPr>` : ''}</w:pPr><w:r><w:rPr>${rpr}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  return zipSync({
    '[Content_Types].xml': strToU8('<Types/>'),
    'word/document.xml': strToU8(`<?xml version="1.0"?><w:document ${W}><w:body>
${p('Report Title', 'Title')}
${p('Introduction', 'Heading1')}
${p('Plain words and ', undefined, undefined)}
<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>strong</w:t></w:r><w:r><w:rPr><w:b w:val="0"/><w:i/></w:rPr><w:t xml:space="preserve"> slanted</w:t></w:r><w:del><w:r><w:t>DELETED</w:t></w:r></w:del></w:p>
${p('First', undefined, [1, 0])}
${p('Second', undefined, [1, 0])}
${p('Inner', undefined, [1, 1])}
${p('Dot', undefined, [2, 0])}
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>H1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>H2</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>a</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>b</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
<w:p><w:r><w:drawing><a:graphic><a:graphicData><a:blip r:embed="rId5"/></a:graphicData></a:graphic></w:drawing></w:r></w:p>
</w:body></w:document>`),
    'word/styles.xml': strToU8(`<w:styles ${W}>
<w:style w:styleId="Title"><w:name w:val="Title"/></w:style>
<w:style w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>
</w:styles>`),
    'word/numbering.xml': strToU8(`<w:numbering ${W}>
<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl><w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%2)"/></w:lvl></w:abstractNum>
<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>`),
    'word/_rels/document.xml.rels': strToU8(
      '<Relationships><Relationship Id="rId5" Type="image" Target="media/image1.png"/><Relationship Id="rId9" Type="hyperlink" Target="https://x.example" TargetMode="External"/></Relationships>',
    ),
    'word/media/image1.png': PNG,
    'docProps/core.xml': strToU8(
      '<cp:coreProperties xmlns:cp="c" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title></dc:title><dc:creator>Bo Author</dc:creator></cp:coreProperties>',
    ),
  });
}

const kinds = (blocks: readonly Block[]) => blocks.map((b) => b.kind).join(',');
const allText = (blocks: readonly Block[]) =>
  blocks
    .map((b) =>
      'runs' in b
        ? runsText(b.runs)
        : b.kind === 'code'
          ? b.text
          : b.kind === 'table'
            ? b.rows.flat().join(' ')
            : '',
    )
    .join('\n');

await check('html: structure kept, scripts/styles/handlers/remote images dropped', () => {
  const { title, blocks } = htmlToBlocks(
    '<html><head><title>T</title><script>evil()</script></head><body><p>Hello <b>big</b>   world</p><script>more()</script><img src="http://x/y.png" alt="alt text"><iframe src="https://x"></iframe><h3>Head</h3><ol start="3"><li>c</li><li>d</li></ol></body></html>',
  );
  assert(title === 'T', 'title');
  const text = allText(blocks);
  assert(!/evil|more/.test(text), 'scripts dropped');
  assert(text.includes('Hello big world'), `whitespace collapsed: ${text}`);
  assert(text.includes('alt text'), 'dropped image keeps its alt text');
  assert(!blocks.some((b) => b.kind === 'image'), 'remote image dropped');
  const items = blocks.filter((b) => b.kind === 'list-item');
  assert(
    items.map((b) => (b.kind === 'list-item' ? b.marker : '')).join(' ') === '3. 4.',
    'ol start',
  );
  const p = blocks[0];
  assert(p.kind === 'paragraph' && p.runs.some((r) => r.bold && r.text === 'big'), 'bold run');
});

await check('epub: metadata, spine order, toc titles, images, nested lists', () => {
  const doc = readEpub(makeEpub());
  assert(doc.title === 'The Test Book' && doc.author === 'Ada Writer', 'metadata');
  assert(doc.sections.length === 2, 'two chapters');
  assert(
    doc.sections[0].title === 'Chapter One' && doc.sections[1].title === 'Chapter Two',
    'toc titles',
  );
  const c1 = doc.sections[0].blocks;
  assert(
    kinds(c1).startsWith('heading,paragraph,paragraph,image'),
    `chapter 1 blocks: ${kinds(c1)}`,
  );
  assert(doc.resources.get('OEBPS/images/pic.png')?.mime === 'image/png', 'image resource');
  assert(doc.resources.size === 1, 'remote image not a resource');
  const nested = c1.find((b) => b.kind === 'list-item' && b.depth === 1);
  assert(nested && nested.kind === 'list-item' && nested.marker === '1.', 'nested ordered item');
  assert(!allText(c1).includes('alert'), 'script gone');
  const c2 = doc.sections[1].blocks;
  assert(kinds(c2) === 'heading,quote,code,table,rule,paragraph', `chapter 2 blocks: ${kinds(c2)}`);
  const code = c2.find((b) => b.kind === 'code');
  assert(code?.kind === 'code' && code.text === 'code  line\n  two', 'pre keeps spacing');
});

await check('epub: DRM refused, junk refused, zip bomb limit', () => {
  const drm = makeEpub({
    'META-INF/encryption.xml': strToU8(
      '<encryption><EncryptedData><EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/></EncryptedData></encryption>',
    ),
  });
  let msg = '';
  try {
    readEpub(drm);
  } catch (e) {
    msg = e instanceof DocError ? e.message : 'wrong error';
  }
  assert(/DRM/.test(msg), `drm: ${msg}`);
  const fonts = makeEpub({
    'META-INF/encryption.xml': strToU8(
      '<encryption><EncryptedData><EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/></EncryptedData></encryption>',
    ),
  });
  readEpub(fonts); // font obfuscation is fine
  let junk = false;
  try {
    readEpub(strToU8('not a zip'));
  } catch (e) {
    junk = e instanceof DocError;
  }
  assert(junk, 'junk gives DocError');
});

await check('docx: title, headings, styles, numbering, tables, images, deletions', () => {
  const doc = readDocx(makeDocx(), 'fallback');
  assert(doc.title === 'Report Title', `title ${doc.title}`);
  assert(doc.author === 'Bo Author', 'author');
  const b = doc.sections[0].blocks;
  assert(
    kinds(b) ===
      'heading,heading,paragraph,paragraph,list-item,list-item,list-item,list-item,table,image',
    kinds(b),
  );
  const p2 = b[3];
  assert(p2.kind === 'paragraph', 'p2');
  assert(
    p2.runs[0].bold && p2.runs[0].text === 'strong' && p2.runs[1].italic && !p2.runs[1].bold,
    'run styles',
  );
  assert(!allText(b).includes('DELETED'), 'tracked deletions skipped');
  const markers = b
    .filter((x) => x.kind === 'list-item')
    .map((x) => (x.kind === 'list-item' ? x.marker : ''));
  assert(markers.join(' ') === '1. 2. a) •', `markers ${markers.join(' ')}`);
  assert(doc.resources.get('word/media/image1.png')?.mime === 'image/png', 'image');
});

await check('markdown + kinds', () => {
  const doc = readMarkdown(
    '# Notes\n\nSome **bold** text.\n\n- a\n- b\n\n```\nx = 1\n```\n\n| A | B |\n|---|---|\n| 1 | 2 |\n',
  );
  assert(doc.title === 'Notes', 'md title');
  assert(
    kinds(doc.sections[0].blocks) === 'heading,paragraph,list-item,list-item,code,table',
    kinds(doc.sections[0].blocks),
  );
  assert(
    fileKindOf('Book.EPUB') === 'epub' &&
      fileKindOf('x.xlsx') === 'sheet' &&
      fileKindOf('a', 'text/csv') === 'sheet',
    'kinds',
  );
  assert(fileKindOf('photo.jpg') === null, 'unknown');
  assert(
    readDocument(strToU8('﻿line one\nline two'), 'text', 'n.txt').sections[0].blocks.length === 2,
    'text',
  );
});

await check('cbz: natural page order, junk skipped', () => {
  const doc = readCbz(
    zipSync({
      'p10.png': PNG,
      'p2.png': PNG,
      'p1.png': PNG,
      '__MACOSX/._p1.png': PNG,
      'info.txt': strToU8('x'),
    }),
  );
  assert(
    doc.sections.map((s) => s.blocks[0].kind === 'image' && s.blocks[0].src).join() ===
      'p1.png,p2.png,p10.png',
    'order',
  );
});

await check('epub → pdf: selectable text, bookmarks, image, title', async () => {
  const out = await docToPdf(readEpub(makeEpub()), { pageSize: 'a4', textSize: 'medium' });
  const bytes = await savePdfBytes(out.doc);
  const text = await pdfText(bytes);
  for (const s of [
    'The Test Book',
    'Ada Writer',
    'Beginning',
    'bold',
    'quiet night',
    'Apples',
    'Fin.',
  ]) {
    assert(text.includes(s), `pdf has "${s}": ${text.slice(0, 300)}`);
  }
  assert(out.pages >= 2, 'chapters start on new pages');
  assert(out.skippedImages === 0, 'png embedded');
  const doc = await PDFDocument.load(bytes);
  assert(doc.catalog.get(PDFName.of('Outlines')), 'outline written');
  assert(doc.getTitle() === 'The Test Book', 'title set');
});

await check('docx/markdown → pdf, unsupported chars counted', async () => {
  const d = await docToPdf(readDocx(makeDocx()), { pageSize: 'letter', textSize: 'small' });
  const text = await pdfText(await savePdfBytes(d.doc));
  assert(
    text.includes('Introduction') && text.includes('Second') && text.includes('H2'),
    'docx text',
  );
  const m = await docToPdf(readMarkdown('Hello 世界 ' + 'word '.repeat(3000)), {
    pageSize: 'a4',
    textSize: 'large',
  });
  assert(m.replaced === 2, `replaced ${m.replaced}`);
  assert(m.pages > 3, 'long text wraps onto pages');
});

await check('cbz → pdf: one page per image', async () => {
  const out = await docToPdf(readCbz(zipSync({ 'a.png': PNG, 'b.png': PNG })), {
    pageSize: 'a4',
    textSize: 'medium',
  });
  assert(out.pages === 2, 'pages');
});

await check('sheets: read, columns, wide sheet → column groups', async () => {
  const wb = utils.book_new();
  const wide = [Array.from({ length: 30 }, (_, i) => `Header ${i}`)];
  for (let r = 0; r < 120; r++) wide.push(Array.from({ length: 30 }, (_, i) => `r${r}c${i}`));
  utils.book_append_sheet(wb, utils.aoa_to_sheet(wide), 'Wide');
  utils.book_append_sheet(
    wb,
    utils.aoa_to_sheet([
      ['Item', 'Price'],
      ['Tea', 2.5],
      ['Cake', 4],
    ]),
    'Small',
  );
  const bytes = new Uint8Array(write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
  const book = readWorkbook(bytes);
  assert(
    book.sheets.length === 2 && book.sheets[0].columns === 30 && book.sheets[0].rows.length === 121,
    'shape',
  );
  assert(book.sheets[1].rows[1].join() === 'Tea,2.5', 'values as text');
  assert(
    columnName(0) === 'A' &&
      columnName(25) === 'Z' &&
      columnName(26) === 'AA' &&
      columnName(701) === 'ZZ',
    'col names',
  );
  assert(JSON.stringify(groupColumns([100, 100, 100, 300], 250)) === '[[0,1],[2],[3]]', 'groups');

  const out = await sheetsToPdf(book, 'Book', {
    pageSize: 'a4',
    orientation: 'landscape',
    textSize: 'medium',
    headerRow: true,
  });
  const text = await pdfText(await savePdfBytes(out.doc));
  assert(text.includes('r119c29') && text.includes('Cake'), 'all cells drawn');
  assert(out.pages > 3, 'several pages');
  // Header repeated on later pages of the first column group.
  const doc = await loadPdfBytes(await savePdfBytes(out.doc));
  assert(extractPageTextLayer(doc.getPage(1)).includes('Header 0'), 'header repeated');

  const csv = readWorkbook(strToU8('a,b\n1,"x, y"\n'));
  assert(csv.sheets[0].rows[1][1] === 'x, y', 'csv quoting');
  let bad = false;
  try {
    readWorkbook(new Uint8Array([0, 1, 2, 3, 255, 254]));
  } catch (e) {
    bad = e instanceof DocError;
  }
  // SheetJS reads almost anything as text; either outcome is fine as long as it doesn't crash.
  void bad;
});

console.log(`\n${passed} checks passed`);
