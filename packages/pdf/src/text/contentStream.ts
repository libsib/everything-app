import { PDFArray, PDFDict, PDFName, PDFNumber, PDFPage, PDFRef, PDFStream } from '../core/pdfLib';

import { decodePdfStreamBytes, PdfFontDecoder } from './cmap';

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

type NameOperand = { type: 'name'; value: string };
type BytesOperand = { type: 'bytes'; bytes: Uint8Array };
type Operand = number | string | NameOperand | BytesOperand | Operand[] | Record<string, unknown>;
type Operation = { name: string; args: Operand[] };

const isWhitespace = (b: number) =>
  b === 0x00 || b === 0x09 || b === 0x0a || b === 0x0c || b === 0x0d || b === 0x20;

const isDelimiter = (b: number) =>
  b === 0x28 || // (
  b === 0x29 || // )
  b === 0x3c || // <
  b === 0x3e || // >
  b === 0x5b || // [
  b === 0x5d || // ]
  b === 0x7b || // {
  b === 0x7d || // }
  b === 0x2f || // /
  b === 0x25; // %

const isDigit = (b: number) => b >= 0x30 && b <= 0x39;
const isNumericStart = (b: number) => isDigit(b) || b === 0x2b || b === 0x2d || b === 0x2e;

class ContentTokenizer {
  private idx = 0;

  constructor(private readonly bytes: Uint8Array) {}

  parse(): Operation[] {
    const ops: Operation[] = [];
    let args: Operand[] = [];

    while (this.idx < this.bytes.length) {
      this.skipSpaceAndComments();
      if (this.idx >= this.bytes.length) break;

      const b = this.bytes[this.idx];
      if (b === 0x2f) {
        args.push(this.readName());
      } else if (b === 0x28) {
        args.push(this.readLiteralString());
      } else if (b === 0x3c && this.bytes[this.idx + 1] === 0x3c) {
        args.push(this.readDict());
      } else if (b === 0x3c) {
        args.push(this.readHexString());
      } else if (b === 0x5b) {
        args.push(this.readArray());
      } else if (isNumericStart(b)) {
        args.push(this.readNumber());
      } else {
        const op = this.readOperator();
        if (op === 'true') {
          args.push(1);
        } else if (op === 'false' || op === 'null') {
          args.push(0);
        } else if (op === 'BI') {
          this.skipInlineImage();
          args = [];
        } else if (op.length > 0) {
          ops.push({ name: op, args });
          args = [];
        } else {
          // Avoid infinite loop on unexpected stray byte
          this.idx++;
        }
      }
    }

    return ops;
  }

  private skipSpaceAndComments() {
    while (this.idx < this.bytes.length) {
      const b = this.bytes[this.idx];
      if (isWhitespace(b)) {
        this.idx++;
        continue;
      }
      if (b === 0x25) {
        while (this.idx < this.bytes.length) {
          const c = this.bytes[this.idx++];
          if (c === 0x0a || c === 0x0d) break;
        }
        continue;
      }
      break;
    }
  }

  private readName(): NameOperand {
    this.idx++; // /
    let raw = '';
    while (this.idx < this.bytes.length) {
      const b = this.bytes[this.idx];
      if (isWhitespace(b) || isDelimiter(b)) break;
      raw += String.fromCharCode(b);
      this.idx++;
    }
    const value = raw.replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    return { type: 'name', value };
  }

  private readNumber(): number {
    let raw = '';
    while (this.idx < this.bytes.length) {
      const b = this.bytes[this.idx];
      if (!isNumericStart(b)) break;
      raw += String.fromCharCode(b);
      this.idx++;
      if (b === 0x2e) break;
    }
    while (this.idx < this.bytes.length && isDigit(this.bytes[this.idx])) {
      raw += String.fromCharCode(this.bytes[this.idx++]);
    }
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  }

  private readHexString(): BytesOperand {
    this.idx++; // <
    let hex = '';
    while (this.idx < this.bytes.length) {
      const b = this.bytes[this.idx++];
      if (b === 0x3e) break; // >
      if (!isWhitespace(b)) hex += String.fromCharCode(b);
    }
    if (hex.length % 2 === 1) hex += '0';
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) {
      const byte = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
      out[i] = Number.isNaN(byte) ? 0 : byte;
    }
    return { type: 'bytes', bytes: out };
  }

  private readLiteralString(): BytesOperand {
    this.idx++; // (
    const out: number[] = [];
    let depth = 1;
    while (this.idx < this.bytes.length && depth > 0) {
      const b = this.bytes[this.idx++];
      if (b === 0x5c) {
        // backslash escape
        if (this.idx >= this.bytes.length) break;
        const esc = this.bytes[this.idx++];
        if (esc === 0x6e)
          out.push(0x0a); // \n
        else if (esc === 0x72)
          out.push(0x0d); // \r
        else if (esc === 0x74)
          out.push(0x09); // \t
        else if (esc === 0x62)
          out.push(0x08); // \b
        else if (esc === 0x66)
          out.push(0x0c); // \f
        else if (esc === 0x28 || esc === 0x29 || esc === 0x5c) out.push(esc);
        else if (esc >= 0x30 && esc <= 0x37) {
          let oct = String.fromCharCode(esc);
          for (let k = 0; k < 2 && this.idx < this.bytes.length; k++) {
            const next = this.bytes[this.idx];
            if (next >= 0x30 && next <= 0x37) {
              oct += String.fromCharCode(next);
              this.idx++;
            } else {
              break;
            }
          }
          out.push(parseInt(oct, 8) & 0xff);
        } else if (esc === 0x0d || esc === 0x0a) {
          if (esc === 0x0d && this.bytes[this.idx] === 0x0a) this.idx++;
        } else {
          out.push(esc);
        }
      } else if (b === 0x28) {
        depth++;
        out.push(b);
      } else if (b === 0x29) {
        depth--;
        if (depth > 0) out.push(b);
      } else {
        out.push(b);
      }
    }
    return { type: 'bytes', bytes: Uint8Array.from(out) };
  }

  private readArray(): Operand[] {
    this.idx++; // [
    const items: Operand[] = [];
    while (this.idx < this.bytes.length) {
      this.skipSpaceAndComments();
      if (this.idx >= this.bytes.length) break;
      const b = this.bytes[this.idx];
      if (b === 0x5d) {
        this.idx++;
        break;
      }
      if (b === 0x2f) items.push(this.readName());
      else if (b === 0x28) items.push(this.readLiteralString());
      else if (b === 0x3c && this.bytes[this.idx + 1] === 0x3c) items.push(this.readDict());
      else if (b === 0x3c) items.push(this.readHexString());
      else if (b === 0x5b) items.push(this.readArray());
      else if (isNumericStart(b)) items.push(this.readNumber());
      else {
        const op = this.readOperator();
        if (!op) this.idx++;
      }
    }
    return items;
  }

  private readDict(): Record<string, unknown> {
    this.idx += 2; // <<
    const dict: Record<string, unknown> = {};
    while (this.idx < this.bytes.length) {
      this.skipSpaceAndComments();
      if (this.bytes[this.idx] === 0x3e && this.bytes[this.idx + 1] === 0x3e) {
        this.idx += 2;
        break;
      }
      if (this.bytes[this.idx] !== 0x2f) {
        this.idx++;
        continue;
      }
      const key = this.readName().value;
      this.skipSpaceAndComments();
      const b = this.bytes[this.idx];
      let val: unknown;
      if (b === 0x2f) val = this.readName();
      else if (b === 0x28) val = this.readLiteralString();
      else if (b === 0x3c && this.bytes[this.idx + 1] === 0x3c) val = this.readDict();
      else if (b === 0x3c) val = this.readHexString();
      else if (b === 0x5b) val = this.readArray();
      else if (isNumericStart(b)) val = this.readNumber();
      else val = this.readOperator();
      dict[key] = val;
    }
    return dict;
  }

  private readOperator(): string {
    const first = this.bytes[this.idx];
    if (first === 0x27 || first === 0x22) {
      this.idx++;
      return String.fromCharCode(first);
    }
    let op = '';
    while (this.idx < this.bytes.length) {
      const b = this.bytes[this.idx];
      if (isWhitespace(b) || isDelimiter(b)) break;
      op += String.fromCharCode(b);
      this.idx++;
    }
    return op;
  }

  private skipInlineImage() {
    while (this.idx < this.bytes.length) {
      this.skipSpaceAndComments();
      if (this.idx >= this.bytes.length) return;
      if (
        this.bytes[this.idx] === 0x49 && // I
        this.bytes[this.idx + 1] === 0x44 && // D
        (this.idx + 2 >= this.bytes.length ||
          isWhitespace(this.bytes[this.idx + 2]) ||
          isDelimiter(this.bytes[this.idx + 2]))
      ) {
        this.idx += 2;
        if (this.idx < this.bytes.length && isWhitespace(this.bytes[this.idx])) this.idx++;
        break;
      }
      const op = this.readOperator();
      if (!op) this.idx++;
    }
    while (this.idx < this.bytes.length) {
      if (
        this.bytes[this.idx] === 0x45 && // E
        this.bytes[this.idx + 1] === 0x49 && // I
        (this.idx === 0 || isWhitespace(this.bytes[this.idx - 1]))
      ) {
        const after = this.bytes[this.idx + 2];
        if (after === undefined || isWhitespace(after) || isDelimiter(after)) {
          this.idx += 2;
          return;
        }
      }
      this.idx++;
    }
  }
}

function mulMatrix(m1: Matrix, m2: Matrix): Matrix {
  return [
    m1[0] * m2[0] + m1[1] * m2[2],
    m1[0] * m2[1] + m1[1] * m2[3],
    m1[2] * m2[0] + m1[3] * m2[2],
    m1[2] * m2[1] + m1[3] * m2[3],
    m1[4] * m2[0] + m1[5] * m2[2] + m2[4],
    m1[4] * m2[1] + m1[5] * m2[3] + m2[5],
  ];
}

function argsToMatrix(args: Operand[]): Matrix | null {
  if (args.length < 6) return null;
  for (let i = 0; i < 6; i++) {
    if (typeof args[i] !== 'number') return null;
  }
  return [
    args[0] as number,
    args[1] as number,
    args[2] as number,
    args[3] as number,
    args[4] as number,
    args[5] as number,
  ];
}

function isName(v: Operand | undefined): v is NameOperand {
  return Boolean(
    v && typeof v === 'object' && !Array.isArray(v) && 'type' in v && v.type === 'name',
  );
}

function isBytes(v: Operand | undefined): v is BytesOperand {
  return Boolean(
    v && typeof v === 'object' && !Array.isArray(v) && 'type' in v && v.type === 'bytes',
  );
}

/** Rough glyph advance width (in em units) to detect word gaps across Td/Tm jumps. */
function estimateTextWidth(text: string, fontSize: number): number {
  let ems = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ' || ch === '\t') ems += 0.26;
    else if ('iljtfrI.,:;!|\'"`'.includes(ch)) ems += 0.29;
    else if ('MWmw@#%&'.includes(ch)) ems += 0.8;
    else if (ch >= 'A' && ch <= 'Z') ems += 0.66;
    else ems += 0.52;
  }
  return ems * fontSize;
}

function fallbackDecodeBytes(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 0x20 && b <= 0x7e) || b === 0x09) out += String.fromCharCode(b);
  }
  return out;
}

function mergeStreamParts(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length + 1;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
    out[offset++] = 0x0a;
  }
  return out;
}

function readPageContentBytes(page: PDFPage): Uint8Array {
  const contents = page.node.Contents();
  if (!contents) return new Uint8Array(0);
  if (contents instanceof PDFStream) return decodePdfStreamBytes(contents);
  if (contents instanceof PDFArray) {
    const parts: Uint8Array[] = [];
    for (let i = 0; i < contents.size(); i++) {
      const item = contents.lookup(i);
      if (item instanceof PDFStream) parts.push(decodePdfStreamBytes(item));
    }
    return mergeStreamParts(parts);
  }
  return new Uint8Array(0);
}

function lookupResource(
  resources: PDFDict | undefined,
  category: string,
  name: string,
  page: PDFPage,
) {
  if (!resources) return undefined;
  const dict = resources.lookupMaybe(PDFName.of(category), PDFDict);
  if (!dict) return undefined;
  const entry = dict.get(PDFName.of(name));
  return entry instanceof PDFRef ? page.node.context.lookup(entry) : entry;
}

function readFormMatrix(dict: PDFDict): Matrix {
  const arr = dict.lookupMaybe(PDFName.of('Matrix'), PDFArray);
  if (!arr || arr.size() < 6) return [...IDENTITY];
  const m: number[] = [];
  for (let i = 0; i < 6; i++) {
    const n = arr.lookup(i);
    m.push(n instanceof PDFNumber ? n.asNumber() : 0);
  }
  return m as Matrix;
}

type TextCursor = {
  lineCoord: number;
  horizCoord: number;
  endHorizCoord: number;
  fontSize: number;
  rotated: boolean;
};

type Collector = {
  parts: string[];
  lastChar: string;
  cursor: TextCursor | null;
};

function appendChunk(
  collector: Collector,
  chunk: string,
  trm: Matrix,
  rawFontSize: number,
  fromKerningSpace: boolean,
) {
  if (!chunk) return;

  const rotated = Math.abs(trm[1]) > Math.abs(trm[0]);
  const lineCoord = rotated ? trm[4] : trm[5];
  const horizCoord = rotated ? trm[5] : trm[4];
  const scale = rotated ? Math.hypot(trm[0], trm[1]) : Math.hypot(trm[2], trm[3]);
  const effectiveSize = Math.min(48, Math.max(6, (rawFontSize || 12) * (scale || 1)));
  const width = estimateTextWidth(chunk, effectiveSize);

  if (collector.cursor) {
    const prev = collector.cursor;
    const dy = Math.abs(lineCoord - prev.lineCoord);
    const lineHeight = Math.max(prev.fontSize, effectiveSize);
    const sameLine = prev.rotated === rotated && dy <= Math.max(2, lineHeight * 0.42);

    if (!sameLine) {
      if (collector.lastChar !== '\n') {
        collector.parts.push(dy > lineHeight * 2.0 ? '\n\n' : '\n');
        collector.lastChar = '\n';
      }
    } else if (
      !fromKerningSpace &&
      collector.lastChar !== ' ' &&
      collector.lastChar !== '\n' &&
      !/^\s/.test(chunk)
    ) {
      const gap = horizCoord - prev.endHorizCoord;
      if (gap > lineHeight * 0.16 || horizCoord < prev.horizCoord - lineHeight) {
        collector.parts.push(' ');
        collector.lastChar = ' ';
      }
    }
  }

  collector.parts.push(chunk);
  collector.lastChar = chunk[chunk.length - 1];
  collector.cursor = {
    lineCoord,
    horizCoord,
    endHorizCoord: horizCoord + width,
    fontSize: effectiveSize,
    rotated,
  };
}

function walkStream(
  bytes: Uint8Array,
  resources: PDFDict | undefined,
  page: PDFPage,
  initialCtm: Matrix,
  collector: Collector,
  visitedForms: Set<PDFStream>,
  depth: number,
) {
  if (bytes.length === 0 || depth > 12) return;

  const ops = new ContentTokenizer(bytes).parse();
  const fontCache = new Map<string, PdfFontDecoder>();
  const ctmStack: Matrix[] = [];
  let ctm: Matrix = [...initialCtm];
  let tm: Matrix = [...IDENTITY];
  let tlm: Matrix = [...IDENTITY];
  let leading = 0;
  let fontSize = 12;
  let currentFont: PdfFontDecoder | undefined;

  const resolveFont = (name: string): PdfFontDecoder | undefined => {
    const cached = fontCache.get(name);
    if (cached) return cached;
    const fontObj = lookupResource(resources, 'Font', name, page);
    if (!(fontObj instanceof PDFDict)) return undefined;
    const decoder = PdfFontDecoder.forFontDict(fontObj);
    fontCache.set(name, decoder);
    return decoder;
  };

  const decodeBytes = (b: Uint8Array) =>
    currentFont ? currentFont.decode(b) : fallbackDecodeBytes(b);

  const emitShowString = (b: Uint8Array) => {
    const text = decodeBytes(b);
    if (!text) return;
    const trm = mulMatrix(tm, ctm);
    appendChunk(collector, text, trm, fontSize, false);
    const ems = estimateTextWidth(text, fontSize || 12);
    tm = mulMatrix([1, 0, 0, 1, ems, 0], tm);
  };

  for (const op of ops) {
    switch (op.name) {
      case 'q':
        ctmStack.push([...ctm]);
        break;
      case 'Q':
        ctm = ctmStack.pop() ?? [...initialCtm];
        break;
      case 'cm': {
        const m = argsToMatrix(op.args);
        if (m) ctm = mulMatrix(m, ctm);
        break;
      }
      case 'BT':
        tm = [...IDENTITY];
        tlm = [...IDENTITY];
        break;
      case 'Tf': {
        if (isName(op.args[0])) currentFont = resolveFont(op.args[0].value);
        if (typeof op.args[1] === 'number' && op.args[1] > 0) fontSize = op.args[1];
        break;
      }
      case 'TL':
        if (typeof op.args[0] === 'number') leading = op.args[0];
        break;
      case 'Tm': {
        const m = argsToMatrix(op.args);
        if (m) {
          tm = m;
          tlm = [...m];
        }
        break;
      }
      case 'Td': {
        const tx = typeof op.args[0] === 'number' ? op.args[0] : 0;
        const ty = typeof op.args[1] === 'number' ? op.args[1] : 0;
        tm = mulMatrix([1, 0, 0, 1, tx, ty], tlm);
        tlm = [...tm];
        break;
      }
      case 'TD': {
        const tx = typeof op.args[0] === 'number' ? op.args[0] : 0;
        const ty = typeof op.args[1] === 'number' ? op.args[1] : 0;
        leading = -ty;
        tm = mulMatrix([1, 0, 0, 1, tx, ty], tlm);
        tlm = [...tm];
        break;
      }
      case 'T*':
        tm = mulMatrix([1, 0, 0, 1, 0, -leading], tlm);
        tlm = [...tm];
        break;
      case 'Tj':
        if (isBytes(op.args[0])) emitShowString(op.args[0].bytes);
        break;
      case "'":
        tm = mulMatrix([1, 0, 0, 1, 0, -leading], tlm);
        tlm = [...tm];
        if (isBytes(op.args[0])) emitShowString(op.args[0].bytes);
        break;
      case '"':
        tm = mulMatrix([1, 0, 0, 1, 0, -leading], tlm);
        tlm = [...tm];
        if (isBytes(op.args[2])) emitShowString(op.args[2].bytes);
        break;
      case 'TJ': {
        const arr = op.args[0];
        if (!Array.isArray(arr)) break;
        let seenTextInArray = false;
        for (const item of arr) {
          if (typeof item === 'number') {
            if (
              item < -150 &&
              collector.lastChar &&
              collector.lastChar !== ' ' &&
              collector.lastChar !== '\n'
            ) {
              collector.parts.push(' ');
              collector.lastChar = ' ';
            }
            const shift = (-item / 1000) * (fontSize || 12);
            tm = mulMatrix([1, 0, 0, 1, shift, 0], tm);
          } else if (isBytes(item)) {
            const text = decodeBytes(item.bytes);
            if (!text) continue;
            const trm = mulMatrix(tm, ctm);
            appendChunk(collector, text, trm, fontSize, seenTextInArray);
            seenTextInArray = true;
            const ems = estimateTextWidth(text, fontSize || 12);
            tm = mulMatrix([1, 0, 0, 1, ems, 0], tm);
          }
        }
        break;
      }
      case 'Do': {
        if (!isName(op.args[0])) break;
        const xObj = lookupResource(resources, 'XObject', op.args[0].value, page);
        if (!(xObj instanceof PDFStream) || visitedForms.has(xObj)) break;
        if (xObj.dict.lookup(PDFName.of('Subtype')) !== PDFName.of('Form')) break;
        visitedForms.add(xObj);
        const formResources = xObj.dict.lookupMaybe(PDFName.of('Resources'), PDFDict) ?? resources;
        const formCtm = mulMatrix(readFormMatrix(xObj.dict), ctm);
        walkStream(
          decodePdfStreamBytes(xObj),
          formResources,
          page,
          formCtm,
          collector,
          visitedForms,
          depth + 1,
        );
        visitedForms.delete(xObj);
        break;
      }
      default:
        break;
    }
  }
}

/** Extracts plain text from a PDF page's `Contents` streams (and nested Form XObjects). */
export function extractPageTextLayer(page: PDFPage): string {
  const bytes = readPageContentBytes(page);
  if (bytes.length === 0) return '';
  const collector: Collector = { parts: [], lastChar: '', cursor: null };
  walkStream(bytes, page.node.Resources(), page, [...IDENTITY], collector, new Set(), 0);
  return collector.parts
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
