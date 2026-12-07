import type { Doc, DocKind, FileKind } from '@everything/docs';
import { useMemo, useState } from 'react';

import {
  BlockView,
  DocPicker,
  FONT_SIZES,
  LoadingNote,
  ReaderFrame,
  ReaderSettingsBar,
  useBlockPosition,
  useDocOpener,
  useReadFile,
  useReaderSettings,
  ViewerHeader,
  type OpenedDoc,
} from '../../components/docs';
import { ErrorNote, Note } from '../../components/ui';
import { KIND_LABEL } from '../../lib/docs/files';
import { createReadDocWorker, type ReadDocJob } from '../../lib/docs/workers';

const KINDS = ['docx', 'markdown', 'html', 'text'] as const satisfies readonly FileKind[];

type Opener = ReturnType<typeof useDocOpener>;

export default function DocViewerTool() {
  const opener = useDocOpener(KINDS);
  if (!opener.opened) {
    return (
      <DocPicker
        kinds={KINDS}
        opener={opener}
        label="Drop a document"
        hint="Word (.docx), Markdown, HTML or text"
      />
    );
  }
  return <Viewer key={opener.opened.key} opened={opener.opened} opener={opener} />;
}

function Viewer({ opened, opener }: { opened: OpenedDoc; opener: Opener }) {
  const job = useMemo<ReadDocJob>(
    () => ({ file: opened.file, kind: opened.kind as DocKind }),
    [opened],
  );
  const status = useReadFile<ReadDocJob, Doc>(createReadDocWorker, job, opener.remember);
  if (status.state === 'done')
    return <Document doc={status.result} opened={opened} opener={opener} />;
  return (
    <div className="flex flex-col gap-4">
      <ViewerHeader title={opened.file.name} onClose={opener.close} />
      {status.state === 'error' ? (
        <ErrorNote>{status.message}</ErrorNote>
      ) : (
        <LoadingNote>Opening the document…</LoadingNote>
      )}
    </div>
  );
}

function Document({ doc, opened, opener }: { doc: Doc; opened: OpenedDoc; opener: Opener }) {
  const blocks = useMemo(() => doc.sections.flatMap((s) => s.blocks), [doc]);
  const [start] = useState(() => ({ block: opened.position?.block ?? 0 }));
  const [settings, updateSettings] = useReaderSettings();
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const { savePosition } = opener;
  useBlockPosition(surface, start, (block) => savePosition({ block }));

  return (
    <ReaderFrame
      title={doc.title}
      subtitle={`${KIND_LABEL[doc.kind]} · ${opened.file.name}`}
      onClose={opener.close}
      toolbar={<ReaderSettingsBar settings={settings} onChange={updateSettings} />}
    >
      {(full) =>
        blocks.length === 0 ? (
          <Note>This document has no text to show.</Note>
        ) : (
          <div
            ref={setSurface}
            tabIndex={0}
            role="region"
            aria-label={doc.title}
            className={`overflow-y-auto bg-white px-5 py-4 leading-relaxed text-zinc-900 outline-none focus-visible:outline-2 focus-visible:outline-accent sm:px-10 dark:bg-zinc-950 dark:text-zinc-100 ${
              full
                ? 'min-h-0 flex-1'
                : 'h-[70vh] min-h-80 rounded-lg border border-zinc-200 dark:border-zinc-800'
            }`}
            style={{ fontSize: FONT_SIZES[settings.fontSize] }}
          >
            {/* Plain text keeps its line breaks and indentation, without paragraph gaps. */}
            <div
              className={`mx-auto max-w-[42em] ${doc.kind === 'text' ? 'whitespace-pre-wrap [&_p]:my-0' : ''}`}
            >
              <BlockView
                blocks={blocks}
                resources={doc.resources}
                scrollRoot={surface}
                minBlock={start.block}
              />
            </div>
          </div>
        )
      }
    </ReaderFrame>
  );
}
