import {
  decodePDFRawStream,
  PDFArray,
  PDFContentStream,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFStream,
} from '../core/pdfLib';

type CodespaceRange = { byteLength: number; low: number; high: number };

type ToUnicodeMap = {
  ranges: CodespaceRange[];
  byLength: Map<number, Map<number, string>>;
  defaultLength: number;
};

/** Decodes a PDF stream's bytes safely, returning empty bytes if compressed with an unsupported filter. */
export function decodePdfStreamBytes(stream: PDFStream): Uint8Array {
  try {
    if (stream instanceof PDFRawStream) {
      return decodePDFRawStream(stream).decode();
    }
    if (stream instanceof PDFContentStream) {
      return stream.getUnencodedContents();
    }
    return stream.getContents();
  } catch {
    return new Uint8Array(0);
  }
}

function bytesToLatin1(bytes: Uint8Array): string {
  const CHUNK = 8192;
  let out = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    out += String.fromCharCode(...slice);
  }
  return out;
}

function hexToUnicodeString(rawHex: string): string {
  const hex = rawHex.length % 2 === 1 ? `0${rawHex}` : rawHex;
  if (hex.length === 2) {
    return String.fromCharCode(parseInt(hex, 16));
  }
  let out = '';
  for (let i = 0; i < hex.length; i += 4) {
    if (i + 4 <= hex.length) {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
    } else {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
    }
  }
  return out;
}

function incrementUnicodeHex(rawHex: string, offset: number): string {
  if (offset === 0) return hexToUnicodeString(rawHex);
  const hex = rawHex.length % 2 === 1 ? `0${rawHex}` : rawHex;
  if (hex.length <= 4) {
    const cp = parseInt(hex, 16) + offset;
    return cp <= 0xffff ? String.fromCharCode(cp) : String.fromCodePoint(cp);
  }
  const prefix = hexToUnicodeString(hex.slice(0, hex.length - 4));
  const lastUnit = parseInt(hex.slice(hex.length - 4), 16) + offset;
  return prefix + String.fromCharCode(lastUnit & 0xffff);
}

function setMapping(
  byLength: Map<number, Map<number, string>>,
  byteLength: number,
  code: number,
  value: string,
) {
  let map = byLength.get(byteLength);
  if (!map) {
    map = new Map();
    byLength.set(byteLength, map);
  }
  map.set(code, value);
}

/** Parses a PDF `/ToUnicode` CMap stream into code -> Unicode lookup tables. */
export function parseToUnicodeCMap(cmapText: string): ToUnicodeMap {
  const ranges: CodespaceRange[] = [];
  const byLength = new Map<number, Map<number, string>>();

  const spaceRe = /begincodespacerange([\s\S]*?)endcodespacerange/g;
  let block: RegExpExecArray | null;
  while ((block = spaceRe.exec(cmapText))) {
    const pairRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let pair: RegExpExecArray | null;
    while ((pair = pairRe.exec(block[1]))) {
      const byteLength = Math.max(1, Math.ceil(pair[1].length / 2));
      ranges.push({
        byteLength,
        low: parseInt(pair[1], 16),
        high: parseInt(pair[2], 16),
      });
    }
  }
  ranges.sort((a, b) => a.byteLength - b.byteLength);

  const bfcharRe = /beginbfchar([\s\S]*?)endbfchar/g;
  while ((block = bfcharRe.exec(cmapText))) {
    const pairRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let pair: RegExpExecArray | null;
    while ((pair = pairRe.exec(block[1]))) {
      const byteLength = Math.max(1, Math.ceil(pair[1].length / 2));
      setMapping(byLength, byteLength, parseInt(pair[1], 16), hexToUnicodeString(pair[2]));
    }
  }

  const bfrangeRe = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((block = bfrangeRe.exec(cmapText))) {
    const body = block[1];
    const consumedSpans: { start: number; end: number }[] = [];

    const arrayRangeRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[([^\]]*)\]/g;
    let range: RegExpExecArray | null;
    while ((range = arrayRangeRe.exec(body))) {
      consumedSpans.push({ start: range.index, end: range.index + range[0].length });
      const byteLength = Math.max(1, Math.ceil(range[1].length / 2));
      const low = parseInt(range[1], 16);
      const high = parseInt(range[2], 16);
      const dests = [...range[3].matchAll(/<([0-9A-Fa-f]+)>/g)].map((m) => m[1]);
      for (let code = low, idx = 0; code <= high && idx < dests.length; code++, idx++) {
        setMapping(byLength, byteLength, code, hexToUnicodeString(dests[idx]));
      }
    }

    const offsetRangeRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    while ((range = offsetRangeRe.exec(body))) {
      const idx = range.index;
      if (consumedSpans.some((s) => idx >= s.start && idx < s.end)) continue;
      const byteLength = Math.max(1, Math.ceil(range[1].length / 2));
      const low = parseInt(range[1], 16);
      const high = parseInt(range[2], 16);
      // Guard against malformed huge ranges
      const limit = Math.min(high, low + 65535);
      for (let code = low; code <= limit; code++) {
        setMapping(byLength, byteLength, code, incrementUnicodeHex(range[3], code - low));
      }
    }
  }

  let defaultLength = 1;
  if (ranges.length > 0) {
    defaultLength = ranges[0].byteLength;
  } else if (byLength.has(2) && !byLength.has(1)) {
    defaultLength = 2;
  }

  return { ranges, byLength, defaultLength };
}

// Windows-1252 extensions (0x80..0x9F) over ISO-8859-1.
const WIN_ANSI_HIGH: Record<number, number> = {
  0x80: 0x20ac,
  0x82: 0x201a,
  0x83: 0x0192,
  0x84: 0x201e,
  0x85: 0x2026,
  0x86: 0x2020,
  0x87: 0x2021,
  0x88: 0x02c6,
  0x89: 0x2030,
  0x8a: 0x0160,
  0x8b: 0x2039,
  0x8c: 0x0152,
  0x8e: 0x017d,
  0x91: 0x2018,
  0x92: 0x2019,
  0x93: 0x201c,
  0x94: 0x201d,
  0x95: 0x2022,
  0x96: 0x2013,
  0x97: 0x2014,
  0x98: 0x02dc,
  0x99: 0x2122,
  0x9a: 0x0161,
  0x9b: 0x203a,
  0x9c: 0x0153,
  0x9e: 0x017e,
  0x9f: 0x0178,
};

const MAC_ROMAN_HIGH = [
  0x00c4, 0x00c5, 0x00c7, 0x00c9, 0x00d1, 0x00d6, 0x00dc, 0x00e1, 0x00e0, 0x00e2, 0x00e4, 0x00e3,
  0x00e5, 0x00e7, 0x00e9, 0x00e8, 0x00ea, 0x00eb, 0x00ed, 0x00ec, 0x00ee, 0x00ef, 0x00f1, 0x00f3,
  0x00f2, 0x00f4, 0x00f6, 0x00f5, 0x00fa, 0x00f9, 0x00fb, 0x00fc, 0x2020, 0x00b0, 0x00a2, 0x00a3,
  0x00a7, 0x2022, 0x00b6, 0x00df, 0x00ae, 0x00a9, 0x2122, 0x00b4, 0x00a8, 0x2260, 0x00c6, 0x00d8,
  0x221e, 0x00b1, 0x2264, 0x2265, 0x00a5, 0x00b5, 0x2202, 0x2211, 0x220f, 0x03c0, 0x222b, 0x00aa,
  0x00ba, 0x03a9, 0x00e6, 0x00f8, 0x00bf, 0x00a1, 0x00ac, 0x221a, 0x0192, 0x2248, 0x2206, 0x00ab,
  0x00bb, 0x2026, 0x00a0, 0x00c0, 0x00c3, 0x00d5, 0x0152, 0x0153, 0x2013, 0x2014, 0x201c, 0x201d,
  0x2018, 0x2019, 0x00f7, 0x25ca, 0x00ff, 0x0178, 0x2044, 0x20ac, 0x2039, 0x203a, 0xfb01, 0xfb02,
  0x2021, 0x00b7, 0x201a, 0x201e, 0x2030, 0x00c2, 0x00ca, 0x00c1, 0x00cb, 0x00c8, 0x00cd, 0x00ce,
  0x00cf, 0x00cc, 0x00d3, 0x00d4, 0xf8ff, 0x00d2, 0x00da, 0x00db, 0x00d9, 0x0131, 0x02c6, 0x02dc,
  0x00af, 0x02d8, 0x02d9, 0x02da, 0x00b8, 0x02dd, 0x02db, 0x02c7,
] as const;

const STANDARD_ENCODING_OVERRIDES: Record<number, string> = {
  0x27: '\u2019',
  0x60: '\u2018',
  0xa1: '\u00a1',
  0xa2: '\u00a2',
  0xa3: '\u00a3',
  0xa4: '\u2044',
  0xa5: '\u00a5',
  0xa6: '\u0192',
  0xa7: '\u00a7',
  0xa8: '\u00a4',
  0xa9: "'",
  0xaa: '\u201c',
  0xab: '\u00ab',
  0xac: '\u2039',
  0xad: '\u203a',
  0xae: 'fi',
  0xaf: 'fl',
  0xb1: '\u2013',
  0xb2: '\u2020',
  0xb3: '\u2021',
  0xb4: '\u00b7',
  0xb6: '\u00b6',
  0xb7: '\u2022',
  0xb8: '\u201a',
  0xb9: '\u201e',
  0xba: '\u201d',
  0xbb: '\u00bb',
  0xbc: '\u2026',
  0xbd: '\u2030',
  0xbf: '\u00bf',
  0xc1: '`',
  0xc2: '\u00b4',
  0xc3: '\u02c6',
  0xc4: '\u02dc',
  0xc5: '\u00af',
  0xc6: '\u02d8',
  0xc7: '\u02d9',
  0xc8: '\u00a8',
  0xca: '\u02da',
  0xcb: '\u00b8',
  0xcd: '\u02dd',
  0xce: '\u02db',
  0xcf: '\u02c7',
  0xd0: '\u2014',
  0xe1: '\u00c6',
  0xe3: '\u00aa',
  0xe8: '\u0141',
  0xe9: '\u00d8',
  0xea: '\u0152',
  0xeb: '\u00ba',
  0xf1: '\u00e6',
  0xf5: '\u0131',
  0xf8: '\u0142',
  0xf9: '\u00f8',
  0xfa: '\u0153',
  0xfb: '\u00df',
};

const GLYPH_NAMES: Record<string, string> = {
  space: ' ',
  exclam: '!',
  quotedbl: '"',
  numbersign: '#',
  dollar: '$',
  percent: '%',
  ampersand: '&',
  quotesingle: "'",
  quoteright: '\u2019',
  quoteleft: '\u2018',
  quotedblleft: '\u201c',
  quotedblright: '\u201d',
  quotesinglbase: '\u201a',
  quotedblbase: '\u201e',
  parenleft: '(',
  parenright: ')',
  asterisk: '*',
  plus: '+',
  comma: ',',
  hyphen: '-',
  minus: '\u2212',
  endash: '\u2013',
  emdash: '\u2014',
  period: '.',
  slash: '/',
  colon: ':',
  semicolon: ';',
  less: '<',
  equal: '=',
  greater: '>',
  question: '?',
  at: '@',
  bracketleft: '[',
  backslash: '\\',
  bracketright: ']',
  asciicircum: '^',
  underscore: '_',
  grave: '`',
  braceleft: '{',
  bar: '|',
  braceright: '}',
  asciitilde: '~',
  bullet: '\u2022',
  ellipsis: '\u2026',
  Euro: '\u20ac',
  trademark: '\u2122',
  registered: '\u00ae',
  copyright: '\u00a9',
  degree: '\u00b0',
  plusminus: '\u00b1',
  multiply: '\u00d7',
  divide: '\u00f7',
  section: '\u00a7',
  paragraph: '\u00b6',
  dagger: '\u2020',
  daggerdbl: '\u2021',
  guillemotleft: '\u00ab',
  guillemotright: '\u00bb',
  guilsinglleft: '\u2039',
  guilsinglright: '\u203a',
  fi: 'fi',
  fl: 'fl',
  ff: 'ff',
  ffi: 'ffi',
  ffl: 'ffl',
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  nbspace: ' ',
};

function glyphNameToUnicode(name: string): string | undefined {
  if (GLYPH_NAMES[name]) return GLYPH_NAMES[name];
  if (name.length === 1) return name;
  const uni = /^uni([0-9A-Fa-f]{4})$/.exec(name);
  if (uni) return String.fromCharCode(parseInt(uni[1], 16));
  const u = /^u([0-9A-Fa-f]{4,6})$/.exec(name);
  if (u) return String.fromCodePoint(parseInt(u[1], 16));
  return undefined;
}

function buildBaseEncodingMap(encodingName?: PDFName): Map<number, string> {
  const map = new Map<number, string>();
  for (let code = 0x20; code <= 0x7e; code++) {
    map.set(code, String.fromCharCode(code));
  }

  if (encodingName === PDFName.of('MacRomanEncoding')) {
    for (let i = 0; i < MAC_ROMAN_HIGH.length; i++) {
      map.set(0x80 + i, String.fromCharCode(MAC_ROMAN_HIGH[i]));
    }
    return map;
  }

  if (encodingName === PDFName.of('StandardEncoding')) {
    for (const [codeStr, ch] of Object.entries(STANDARD_ENCODING_OVERRIDES)) {
      map.set(Number(codeStr), ch);
    }
    return map;
  }

  // WinAnsiEncoding (and default for simple fonts)
  for (let code = 0xa0; code <= 0xff; code++) {
    map.set(code, String.fromCharCode(code));
  }
  for (const [codeStr, cp] of Object.entries(WIN_ANSI_HIGH)) {
    map.set(Number(codeStr), String.fromCharCode(cp));
  }
  return map;
}

function buildSimpleEncoding(font: PDFDict): Map<number, string> | undefined {
  const encoding = font.lookup(PDFName.of('Encoding'));
  if (encoding === PDFName.of('Identity-H') || encoding === PDFName.of('Identity-V')) {
    return undefined;
  }

  if (encoding instanceof PDFDict) {
    const base = encoding.lookup(PDFName.of('BaseEncoding'));
    const map = buildBaseEncodingMap(base instanceof PDFName ? base : undefined);
    const diffs = encoding.lookup(PDFName.of('Differences'));
    if (diffs instanceof PDFArray) {
      let currentCode = 0;
      for (let i = 0; i < diffs.size(); i++) {
        const entry = diffs.lookup(i);
        if (entry instanceof PDFNumber) {
          currentCode = entry.asNumber();
        } else if (entry instanceof PDFName) {
          const ch = glyphNameToUnicode(entry.decodeText());
          if (ch !== undefined) map.set(currentCode, ch);
          currentCode++;
        }
      }
    }
    return map;
  }

  if (encoding instanceof PDFName) {
    return buildBaseEncodingMap(encoding);
  }

  const subtype = font.lookup(PDFName.of('Subtype'));
  if (
    subtype === PDFName.of('Type1') ||
    subtype === PDFName.of('TrueType') ||
    subtype === PDFName.of('MMType1')
  ) {
    return buildBaseEncodingMap(undefined);
  }

  return undefined;
}

/** Decodes character-code byte strings from a PDF content stream using a font dictionary. */
export class PdfFontDecoder {
  private constructor(
    private readonly toUnicode: ToUnicodeMap | undefined,
    private readonly simpleEncoding: Map<number, string> | undefined,
    private readonly fallbackByteLength: number,
  ) {}

  static forFontDict(font: PDFDict): PdfFontDecoder {
    const toUnicodeObj = font.lookup(PDFName.of('ToUnicode'));
    let toUnicode: ToUnicodeMap | undefined;
    if (toUnicodeObj instanceof PDFStream) {
      const bytes = decodePdfStreamBytes(toUnicodeObj);
      if (bytes.length > 0) {
        toUnicode = parseToUnicodeCMap(bytesToLatin1(bytes));
      }
    }

    const subtype = font.lookup(PDFName.of('Subtype'));
    const encoding = font.lookup(PDFName.of('Encoding'));
    const isTwoByte =
      subtype === PDFName.of('Type0') ||
      encoding === PDFName.of('Identity-H') ||
      encoding === PDFName.of('Identity-V');

    const fallbackByteLength = toUnicode ? toUnicode.defaultLength : isTwoByte ? 2 : 1;

    return new PdfFontDecoder(toUnicode, buildSimpleEncoding(font), fallbackByteLength);
  }

  decode(bytes: Uint8Array): string {
    let out = '';
    let i = 0;
    while (i < bytes.length) {
      let step = this.fallbackByteLength;
      let code = 0;

      if (this.toUnicode && this.toUnicode.ranges.length > 0) {
        let matched = false;
        for (const r of this.toUnicode.ranges) {
          if (i + r.byteLength > bytes.length) continue;
          let candidate = 0;
          for (let b = 0; b < r.byteLength; b++) {
            candidate = (candidate << 8) | bytes[i + b];
          }
          if (candidate >= r.low && candidate <= r.high) {
            step = r.byteLength;
            code = candidate;
            matched = true;
            break;
          }
        }
        if (!matched) {
          if (i + step > bytes.length) break;
          for (let b = 0; b < step; b++) {
            code = (code << 8) | bytes[i + b];
          }
        }
      } else {
        if (i + step > bytes.length) break;
        for (let b = 0; b < step; b++) {
          code = (code << 8) | bytes[i + b];
        }
      }

      if (this.toUnicode) {
        const mapped = this.toUnicode.byLength.get(step)?.get(code);
        if (mapped !== undefined) {
          out += mapped;
          i += step;
          continue;
        }
      }

      if (step === 1 && this.simpleEncoding) {
        const mapped = this.simpleEncoding.get(code);
        if (mapped !== undefined) {
          out += mapped;
          i += 1;
          continue;
        }
      }

      if (step === 1 && ((code >= 0x20 && code <= 0x7e) || code === 0x09)) {
        out += String.fromCharCode(code);
      }

      i += step;
    }
    return out;
  }
}
