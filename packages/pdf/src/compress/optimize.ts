/**
 * Lossless PDF structural optimization: strips editor junk (/PieceInfo, /Thumb),
 * removes unreachable indirect objects, deduplicates identical indirect streams,
 * and Flate-compresses uncompressed or legacy-encoded non-image streams.
 */
import { zlibSync } from 'fflate';

import { imageFilters, isImageStream } from '../core/images';
import {
  decodePDFRawStream,
  PDFArray,
  PDFBool,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  type PDFDocument,
  type PDFObject,
} from '../core/pdfLib';

const N = {
  PieceInfo: PDFName.of('PieceInfo'),
  Thumb: PDFName.of('Thumb'),
  Type: PDFName.of('Type'),
  Subtype: PDFName.of('Subtype'),
  Form: PDFName.of('Form'),
  Catalog: PDFName.of('Catalog'),
  Pages: PDFName.of('Pages'),
  Page: PDFName.of('Page'),
  XRef: PDFName.of('XRef'),
  ObjStm: PDFName.of('ObjStm'),
  Sig: PDFName.of('Sig'),
  Filter: PDFName.of('Filter'),
  FlateDecode: PDFName.of('FlateDecode'),
  DecodeParms: PDFName.of('DecodeParms'),
  Length: PDFName.of('Length'),
  Resources: PDFName.of('Resources'),
  Font: PDFName.of('Font'),
  XObject: PDFName.of('XObject'),
  Pattern: PDFName.of('Pattern'),
  Shading: PDFName.of('Shading'),
  ExtGState: PDFName.of('ExtGState'),
  ColorSpace: PDFName.of('ColorSpace'),
  Properties: PDFName.of('Properties'),
  AcroForm: PDFName.of('AcroForm'),
  DR: PDFName.of('DR'),
  Annots: PDFName.of('Annots'),
  AP: PDFName.of('AP'),
  CharProcs: PDFName.of('CharProcs'),
};

const RESOURCE_GROUPS = [
  N.Font,
  N.XObject,
  N.Pattern,
  N.Shading,
  N.ExtGState,
  N.ColorSpace,
  N.Properties,
] as const;

const MAX_RESOURCE_DEPTH = 16;

const SKIP_DEDUP_TYPES = new Set<PDFName>([N.Catalog, N.Pages, N.Page, N.XRef, N.ObjStm, N.Sig]);
const SKIP_FLATE_TYPES = new Set<PDFName>([N.XRef, N.ObjStm, N.Sig]);
const LEGACY_FILTERS = new Set<PDFName>(
  ['LZWDecode', 'RunLengthDecode', 'ASCII85Decode', 'ASCIIHexDecode'].map(PDFName.of),
);

export type OptimizeStats = {
  removedJunk: number;
  removedUnusedResources: number;
  removedOrphans: number;
  deduplicatedStreams: number;
  compressedStreams: number;
};

function scanStreamNames(stream: PDFRawStream, out: Set<string>): void {
  try {
    const raw = decodePDFRawStream(stream).decode();
    // PDF content operators reference resources by /Name tokens; scan Latin-1 bytes safely.
    let i = 0;
    while (i < raw.length) {
      if (raw[i] === 0x2f /* '/' */) {
        let j = i + 1;
        while (j < raw.length) {
          const b = raw[j];
          // Stop at whitespace or PDF delimiters: ( ) < > [ ] { } / %
          if (
            b <= 0x20 ||
            b === 0x28 ||
            b === 0x29 ||
            b === 0x3c ||
            b === 0x3e ||
            b === 0x5b ||
            b === 0x5d ||
            b === 0x7b ||
            b === 0x7d ||
            b === 0x2f ||
            b === 0x25
          ) {
            break;
          }
          j++;
        }
        if (j > i + 1) {
          let token = '/';
          for (let k = i + 1; k < j; k++) token += String.fromCharCode(raw[k]);
          out.add(token);
        }
        i = j;
      } else {
        i++;
      }
    }
  } catch {
    // Unreadable content stream: leave its resources alone by marking unknown.
  }
}

function collectContentsStreams(
  obj: PDFObject | undefined,
  doc: PDFDocument,
  out: PDFRawStream[],
): void {
  if (!obj) return;
  const resolved = obj instanceof PDFRef ? doc.context.lookup(obj) : obj;
  if (resolved instanceof PDFRawStream) {
    out.push(resolved);
    return;
  }
  if (resolved instanceof PDFArray) {
    for (let i = 0; i < resolved.size(); i++) {
      const item = doc.context.lookup(resolved.get(i));
      if (item instanceof PDFRawStream) out.push(item);
    }
  }
}

function collectAppearanceStreams(
  apObj: PDFObject | undefined,
  doc: PDFDocument,
  out: PDFRawStream[],
  seen: Set<PDFObject>,
  depth: number,
): void {
  if (!apObj || depth > 8) return;
  const resolved = apObj instanceof PDFRef ? doc.context.lookup(apObj) : apObj;
  if (!resolved || seen.has(resolved)) return;
  seen.add(resolved);
  if (resolved instanceof PDFRawStream) {
    out.push(resolved);
    return;
  }
  if (resolved instanceof PDFDict) {
    for (const [, val] of resolved.entries()) {
      collectAppearanceStreams(val, doc, out, seen, depth + 1);
    }
  }
}

/**
 * Removes unused resource entries (e.g. unreferenced embedded fallback fonts) from
 * page `/Resources` dictionaries so `pruneUnreachableObjects` can drop their backing streams.
 */
export function pruneUnusedPageResources(doc: PDFDocument): number {
  const acro = doc.catalog.lookup(N.AcroForm);
  const acroDr = acro instanceof PDFDict ? acro.lookup(N.DR) : undefined;
  const usage = new Map<PDFDict, Set<string>>();
  const unreadable = new Set<PDFDict>();

  const recordStream = (
    stream: PDFRawStream,
    tokens: Set<string>,
    ownerDict: PDFDict,
    seenStreams: Set<PDFRawStream>,
  ) => {
    if (seenStreams.has(stream)) return;
    seenStreams.add(stream);
    const before = tokens.size;
    scanStreamNames(stream, tokens);
    // If stream had contents but yielded 0 tokens and threw inside scanStreamNames, guard conservatively:
    try {
      decodePDFRawStream(stream).decode();
    } catch {
      if (tokens.size === before) unreadable.add(ownerDict);
    }
  };

  const scanNestedFromResources = (
    res: PDFDict,
    tokens: Set<string>,
    seenStreams: Set<PDFRawStream>,
    depth: number,
  ) => {
    if (depth > MAX_RESOURCE_DEPTH) return;
    // Iterate until no newly referenced Form XObject / Pattern / Type3 font reveals new names.
    let grew = true;
    while (grew) {
      grew = false;
      for (const groupName of [N.XObject, N.Pattern, N.Font]) {
        const group = res.lookup(groupName);
        if (!(group instanceof PDFDict)) continue;
        for (const [key, val] of group.entries()) {
          if (!tokens.has(key.asString())) continue;
          const target = doc.context.lookup(val);
          if (target instanceof PDFRawStream) {
            if (groupName === N.Pattern || target.dict.lookup(N.Subtype) === N.Form) {
              if (!seenStreams.has(target)) {
                const prevSize = tokens.size;
                recordStream(target, tokens, res, seenStreams);
                const innerRes = target.dict.lookup(N.Resources);
                if (innerRes instanceof PDFDict && innerRes !== res) {
                  scanNestedFromResources(innerRes, tokens, seenStreams, depth + 1);
                }
                if (tokens.size > prevSize) grew = true;
              }
            }
          } else if (groupName === N.Font && target instanceof PDFDict) {
            const charProcs = target.lookup(N.CharProcs);
            if (charProcs instanceof PDFDict) {
              for (const [, gp] of charProcs.entries()) {
                const gs = doc.context.lookup(gp);
                if (gs instanceof PDFRawStream && !seenStreams.has(gs)) {
                  const prevSize = tokens.size;
                  recordStream(gs, tokens, res, seenStreams);
                  if (tokens.size > prevSize) grew = true;
                }
              }
            }
          }
        }
      }
    }
  };

  for (const page of doc.getPages()) {
    const res = page.node.Resources();
    if (!(res instanceof PDFDict) || res === acroDr) continue;
    let tokens = usage.get(res);
    if (!tokens) {
      tokens = new Set<string>();
      usage.set(res, tokens);
    }

    const streams: PDFRawStream[] = [];
    collectContentsStreams(page.node.Contents(), doc, streams);
    const annots = page.node.lookup(N.Annots);
    if (annots instanceof PDFArray) {
      const seenAp = new Set<PDFObject>();
      for (let i = 0; i < annots.size(); i++) {
        const annot = doc.context.lookup(annots.get(i));
        if (annot instanceof PDFDict) {
          collectAppearanceStreams(annot.get(N.AP), doc, streams, seenAp, 0);
        }
      }
    }

    const seenStreams = new Set<PDFRawStream>();
    for (const stream of streams) {
      recordStream(stream, tokens, res, seenStreams);
      const streamRes = stream.dict.lookup(N.Resources);
      if (streamRes instanceof PDFDict && streamRes !== res) {
        scanNestedFromResources(streamRes, tokens, seenStreams, 1);
      }
    }
    scanNestedFromResources(res, tokens, seenStreams, 0);
  }

  let removed = 0;
  for (const [res, usedTokens] of usage.entries()) {
    if (unreadable.has(res)) continue;
    for (const groupName of RESOURCE_GROUPS) {
      const group = res.lookup(groupName);
      if (!(group instanceof PDFDict)) continue;
      for (const [key] of group.entries()) {
        if (!usedTokens.has(key.asString())) {
          group.delete(key);
          removed++;
        }
      }
    }
  }
  return removed;
}

/** Deletes editor private blobs (/PieceInfo) and embedded page thumbnails (/Thumb). */
export function stripEditorJunk(doc: PDFDocument): number {
  let removed = 0;
  if (doc.catalog.has(N.PieceInfo)) {
    doc.catalog.delete(N.PieceInfo);
    removed++;
  }
  for (const page of doc.getPages()) {
    if (page.node.has(N.PieceInfo)) {
      page.node.delete(N.PieceInfo);
      removed++;
    }
    if (page.node.has(N.Thumb)) {
      page.node.delete(N.Thumb);
      removed++;
    }
  }
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    if (obj.dict.lookup(N.Subtype) === N.Form && obj.dict.has(N.PieceInfo)) {
      obj.dict.delete(N.PieceInfo);
      removed++;
    }
  }
  return removed;
}

/** Collects every indirect ref reachable from Root and Info in the trailer. */
export function collectReachableRefs(doc: PDFDocument): Set<string> {
  const reachable = new Set<string>();
  const stack: PDFObject[] = [];
  const { Root, Info } = doc.context.trailerInfo;
  if (Root) stack.push(Root);
  if (Info) stack.push(Info);

  while (stack.length > 0) {
    const item = stack.pop()!;
    if (item instanceof PDFRef) {
      const id = item.toString();
      if (reachable.has(id)) continue;
      reachable.add(id);
      let target: PDFObject | undefined;
      try {
        target = doc.context.lookup(item);
      } catch {
        continue;
      }
      if (target) stack.push(target);
      continue;
    }
    if (item instanceof PDFStream) {
      stack.push(item.dict);
      continue;
    }
    if (item instanceof PDFDict) {
      for (const [, value] of item.entries()) stack.push(value);
      continue;
    }
    if (item instanceof PDFArray) {
      for (let i = 0; i < item.size(); i++) stack.push(item.get(i));
    }
  }
  return reachable;
}

/** Removes indirect objects not reachable from trailer Root / Info. */
export function pruneUnreachableObjects(doc: PDFDocument): number {
  const reachable = collectReachableRefs(doc);
  if (reachable.size === 0) return 0;
  let removed = 0;
  for (const [ref] of doc.context.enumerateIndirectObjects()) {
    if (!reachable.has(ref.toString())) {
      doc.context.delete(ref);
      removed++;
    }
  }
  return removed;
}

function serializeDictObject(obj: PDFObject, skipLength = false): string {
  if (obj instanceof PDFRef) return `@${obj.toString()}`;
  if (obj instanceof PDFName) return obj.asString();
  if (obj instanceof PDFNumber) return `#${obj.asNumber()}`;
  if (obj instanceof PDFBool) return obj.asBoolean() ? 'T' : 'F';
  if (obj === PDFNull) return 'null';
  if (obj instanceof PDFHexString) return `<${obj.asString()}>`;
  if (obj instanceof PDFString) return `(${obj.asString()})`;
  if (obj instanceof PDFArray) {
    const parts: string[] = [];
    for (let i = 0; i < obj.size(); i++) parts.push(serializeDictObject(obj.get(i)));
    return `[${parts.join(',')}]`;
  }
  if (obj instanceof PDFDict) {
    const entries = obj
      .entries()
      .filter(([k]) => !(skipLength && k === N.Length))
      .map(([k, v]) => `${k.asString()}:${serializeDictObject(v)}`)
      .sort();
    return `{${entries.join(';')}}`;
  }
  return String(obj);
}

function hashBytes(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    h1 = Math.imul(h1 ^ b, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((b + i) & 0xff), 0x85ebca6b) >>> 0;
  }
  return `${bytes.length}:${h1.toString(36)}:${h2.toString(36)}`;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function rewriteRefs(obj: PDFObject, remap: Map<string, PDFRef>, visited: Set<PDFObject>): void {
  if (visited.has(obj)) return;
  if (obj instanceof PDFStream) {
    visited.add(obj);
    rewriteRefs(obj.dict, remap, visited);
    return;
  }
  if (obj instanceof PDFDict) {
    visited.add(obj);
    for (const [key, val] of obj.entries()) {
      if (val instanceof PDFRef) {
        const canonical = remap.get(val.toString());
        if (canonical) obj.set(key, canonical);
      } else {
        rewriteRefs(val, remap, visited);
      }
    }
    return;
  }
  if (obj instanceof PDFArray) {
    visited.add(obj);
    for (let i = 0; i < obj.size(); i++) {
      const val = obj.get(i);
      if (val instanceof PDFRef) {
        const canonical = remap.get(val.toString());
        if (canonical) obj.set(i, canonical);
      } else {
        rewriteRefs(val, remap, visited);
      }
    }
  }
}

/** Deduplicates identical indirect streams (>= 64 bytes) and rewires references. */
export function deduplicateStreams(doc: PDFDocument): number {
  const buckets = new Map<string, { ref: PDFRef; dictSig: string; bytes: Uint8Array }[]>();
  const remap = new Map<string, PDFRef>();
  const dupRefs: PDFRef[] = [];

  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || obj.transform) continue;
    const type = obj.dict.lookup(N.Type);
    if (type instanceof PDFName && SKIP_DEDUP_TYPES.has(type)) continue;

    const bytes = obj.getContents();
    if (bytes.length < 64) continue;

    const dictSig = serializeDictObject(obj.dict, true);
    const key = hashBytes(bytes);
    const bucket = buckets.get(key) ?? [];
    const match = bucket.find((item) => item.dictSig === dictSig && bytesEqual(item.bytes, bytes));
    if (match) {
      remap.set(ref.toString(), match.ref);
      dupRefs.push(ref);
    } else {
      bucket.push({ ref, dictSig, bytes });
      buckets.set(key, bucket);
    }
  }

  if (remap.size === 0) return 0;

  const visited = new Set<PDFObject>();
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    rewriteRefs(obj, remap, visited);
  }
  for (const dupRef of dupRefs) {
    doc.context.delete(dupRef);
  }
  return remap.size;
}

/** Flate-compresses uncompressed or legacy-encoded non-image streams. */
export function compressNonImageStreams(doc: PDFDocument): number {
  let count = 0;
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || isImageStream(obj) || obj.transform) continue;
    const type = obj.dict.lookup(N.Type);
    if (type instanceof PDFName && SKIP_FLATE_TYPES.has(type)) continue;

    const origSize = obj.getContentsSize();
    if (origSize < 128) continue;

    const filters = imageFilters(obj.dict);
    let decoded: Uint8Array;
    if (filters.length === 0) {
      decoded = obj.getContents();
    } else if (filters.every((f) => LEGACY_FILTERS.has(f)) && !obj.dict.has(N.DecodeParms)) {
      try {
        decoded = decodePDFRawStream(obj).decode();
      } catch {
        continue;
      }
    } else {
      continue;
    }

    const compressed = zlibSync(decoded, { level: decoded.length > 2_000_000 ? 6 : 9 });
    if (compressed.length + 24 < origSize) {
      obj.updateContents(compressed);
      obj.dict.set(N.Filter, N.FlateDecode);
      obj.dict.delete(N.DecodeParms);
      count++;
    }
  }
  return count;
}

/**
 * Runs lossless cleanup and stream compression in place. Safe to run on any PDF
 * (including text-only or zero-image documents).
 */
export function optimizePdfStructure(doc: PDFDocument): OptimizeStats {
  const removedJunk = stripEditorJunk(doc);
  const removedUnusedResources = pruneUnusedPageResources(doc);
  let removedOrphans = pruneUnreachableObjects(doc);
  const compressedStreams = compressNonImageStreams(doc);
  const deduplicatedStreams = deduplicateStreams(doc);
  if (deduplicatedStreams > 0) {
    // Clean up anything that became unreferenced after dedup.
    removedOrphans += pruneUnreachableObjects(doc);
  }
  return {
    removedJunk,
    removedUnusedResources,
    removedOrphans,
    deduplicatedStreams,
    compressedStreams,
  };
}
