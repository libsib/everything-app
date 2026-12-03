import { create } from 'qrcode';

export type QrMatrix = {
  /** Modules per side (without quiet zone). */
  size: number;
  /** SVG path of the dark modules, in module units. */
  path: string;
};

/** Encodes `text` (error correction M) into an SVG path. Throws if the text is too long. */
export function buildQrMatrix(text: string): QrMatrix {
  const { modules } = create(text, { errorCorrectionLevel: 'M' });
  const size = modules.size;
  let path = '';
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (!modules.get(r, c)) {
        c++;
        continue;
      }
      // Merge horizontal runs of dark modules into one rectangle.
      const start = c;
      while (c < size && modules.get(r, c)) c++;
      const run = c - start;
      path += `M${start} ${r}h${run}v1h-${run}z`;
    }
  }
  return { size, path };
}
