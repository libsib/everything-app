import type { FileKind } from '@everything/docs';
import { useEffect } from 'react';

import { DocPicker, useDocOpener, ViewerHeader, type OpenedDoc } from '../../components/docs';
import { LargePdfNote, PreviewStatus, usePdfPreview } from '../../components/pdf';
import { plural } from '../../lib/pdfFiles';
import { PdfPages } from './PdfPages';

const KINDS = ['pdf'] as const satisfies readonly FileKind[];

type Opener = ReturnType<typeof useDocOpener>;

export default function PdfViewerTool() {
  const opener = useDocOpener(KINDS);
  if (!opener.opened) {
    return (
      <DocPicker
        kinds={KINDS}
        opener={opener}
        label="Drop a PDF"
        hint="Password-protected PDFs work too"
      />
    );
  }
  return <Viewer key={opener.opened.key} opened={opener.opened} opener={opener} />;
}

function Viewer({ opened, opener }: { opened: OpenedDoc; opener: Opener }) {
  const preview = usePdfPreview(opened.file);
  const { doc, pages } = preview;
  const { remember, savePosition } = opener;

  useEffect(() => {
    if (doc) remember();
  }, [doc, remember]);

  if (doc) {
    return (
      <PdfPages
        title={opened.file.name}
        subtitle={plural(pages, 'page')}
        onClose={opener.close}
        notes={<LargePdfNote bytes={opened.file.size} />}
        doc={doc}
        pages={pages}
        initialPage={Math.min(opened.position?.page ?? 0, pages - 1)}
        onPage={(page) => savePosition({ page })}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <ViewerHeader title={opened.file.name} onClose={opener.close} />
      <PreviewStatus file={opened.file} preview={preview} />
    </div>
  );
}
