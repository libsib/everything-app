import { LARGE_PDF_BYTES } from '@everything/pdf';

import { formatBytes, Note } from '../ui';

/** Warns when the PDF(s) are above `LARGE_PDF_BYTES`; renders nothing otherwise. */
export function LargePdfNote({ bytes }: { bytes: number }) {
  if (bytes <= LARGE_PDF_BYTES) return null;
  return (
    <Note tone="warning" icon="memory">
      This is a lot of PDF ({formatBytes(bytes)}). It is processed in your browser’s memory, so it
      may be slow or fail on devices with little memory.
    </Note>
  );
}
