/**
 * Helpers for image XObjects (`/Subtype /Image` streams). Pure: no Expo imports.
 */
import { PDFArray, PDFDict, PDFName, PDFNumber, PDFStream, type PDFRawStream } from './pdfLib';

const N = {
  Subtype: PDFName.of('Subtype'),
  Image: PDFName.of('Image'),
  Filter: PDFName.of('Filter'),
  ColorSpace: PDFName.of('ColorSpace'),
  DeviceCMYK: PDFName.of('DeviceCMYK'),
  ICCBased: PDFName.of('ICCBased'),
  N: PDFName.of('N'),
};

/** True if the stream is an image XObject. */
export function isImageStream(stream: PDFRawStream): boolean {
  return stream.dict.lookup(N.Subtype) === N.Image;
}

/** The stream's filters in decode order (`/Filter /X` or `/Filter [/X /Y]`), as names. */
export function imageFilters(dict: PDFDict): PDFName[] {
  const filter = dict.lookup(N.Filter);
  if (filter instanceof PDFName) return [filter];
  if (filter instanceof PDFArray) {
    const names: PDFName[] = [];
    for (let i = 0; i < filter.size(); i++) {
      const f = filter.lookup(i);
      if (f instanceof PDFName) names.push(f);
    }
    return names;
  }
  return [];
}

/** True if the image's colour space is CMYK (DeviceCMYK or a 4-channel ICC profile). */
export function isCmykImage(dict: PDFDict): boolean {
  const cs = dict.lookup(N.ColorSpace);
  if (cs === N.DeviceCMYK) return true;
  if (cs instanceof PDFArray && cs.lookup(0) === N.ICCBased) {
    const icc = cs.lookup(1);
    const n = icc instanceof PDFStream ? icc.dict.lookup(N.N) : undefined;
    return n instanceof PDFNumber && n.asNumber() === 4;
  }
  return false;
}
