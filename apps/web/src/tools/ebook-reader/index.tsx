import type { FileKind } from '@everything/docs';

import { DocPicker, useDocOpener } from '../../components/docs';
import { Reader } from './Reader';

const KINDS = ['epub', 'cbz'] as const satisfies readonly FileKind[];

export default function EbookReaderTool() {
  const opener = useDocOpener(KINDS);
  if (!opener.opened) {
    return (
      <DocPicker
        kinds={KINDS}
        opener={opener}
        label="Drop an e-book or comic"
        hint="EPUB (without DRM) or CBZ"
      />
    );
  }
  return <Reader key={opener.opened.key} opened={opener.opened} opener={opener} />;
}
