import type { Doc, DocKind } from '@everything/docs';
import { useCallback, useMemo, useState, type KeyboardEvent } from 'react';

import {
  BlockView,
  FONT_SIZES,
  LoadingNote,
  ReaderSettingsBar,
  THEME_CLASS,
  useBlockPosition,
  useReadFile,
  useReaderSettings,
  ReaderFrame,
  ViewerHeader,
  type OpenedDoc,
  type useDocOpener,
} from '../../components/docs';
import { Button, ErrorNote, Select } from '../../components/ui';
import { createReadDocWorker, type ReadDocJob } from '../../lib/docs/workers';

type Props = { opened: OpenedDoc; opener: ReturnType<typeof useDocOpener> };

export function Reader({ opened, opener }: Props) {
  const job = useMemo<ReadDocJob>(
    () => ({ file: opened.file, kind: opened.kind as DocKind }),
    [opened],
  );
  const status = useReadFile<ReadDocJob, Doc>(createReadDocWorker, job, opener.remember);

  return (
    <div className="flex flex-col gap-4">
      {status.state === 'done' ? (
        <Book doc={status.result} opened={opened} opener={opener} />
      ) : (
        <>
          <ViewerHeader title={opened.file.name} onClose={opener.close} />
          {status.state === 'error' ? (
            <ErrorNote>{status.message}</ErrorNote>
          ) : (
            <LoadingNote>Opening the book…</LoadingNote>
          )}
        </>
      )}
    </div>
  );
}

function Book({ doc, opened, opener }: Props & { doc: Doc }) {
  const comic = doc.kind === 'cbz';
  const count = doc.sections.length;
  const [start, setStart] = useState(() => {
    const section = Math.min(opened.position?.section ?? 0, count - 1);
    return { section, block: opened.position?.block ?? 0 };
  });
  const [settings, updateSettings] = useReaderSettings();
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const { section } = start;
  const { savePosition } = opener;

  const onBlock = useCallback(
    (block: number) => savePosition({ section, block }),
    [savePosition, section],
  );
  useBlockPosition(surface, start, onBlock);

  const go = (next: number) => {
    if (next < 0 || next >= count) return;
    setStart({ section: next, block: 0 });
    savePosition({ section: next, block: 0 });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') go(section - 1);
    else if (e.key === 'ArrowRight') go(section + 1);
  };

  const label = (i: number) => doc.sections[i].title || `${comic ? 'Page' : 'Part'} ${i + 1}`;
  const options = doc.sections.map((_, i) => ({ value: String(i), label: label(i) }));
  const toolbar = (
    <>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          icon="chevron-left"
          aria-label={comic ? 'Previous page' : 'Previous chapter'}
          disabled={section === 0}
          onClick={() => go(section - 1)}
        />
        <span className="min-w-16 text-center text-sm tabular-nums" aria-live="polite">
          {section + 1} / {count}
        </span>
        <Button
          variant="ghost"
          size="sm"
          icon="chevron-right"
          aria-label={comic ? 'Next page' : 'Next chapter'}
          disabled={section === count - 1}
          onClick={() => go(section + 1)}
        />
      </div>
      {comic ? null : <ReaderSettingsBar settings={settings} onChange={updateSettings} themes />}
    </>
  );

  return (
    <ReaderFrame
      title={doc.title}
      subtitle={doc.author}
      onClose={opener.close}
      extra={
        <div className="w-full sm:w-72">
          <Select
            label={comic ? 'Page' : 'Chapter'}
            options={options}
            value={String(section)}
            onChange={(v) => go(Number(v))}
          />
        </div>
      }
      toolbar={toolbar}
      fullClass={comic ? undefined : THEME_CLASS[settings.theme]}
    >
      {(full) => (
        <div
          ref={setSurface}
          tabIndex={0}
          role="region"
          aria-label={`${label(section)} (left and right arrow keys turn ${comic ? 'pages' : 'chapters'})`}
          onKeyDown={onKeyDown}
          className={`overflow-y-auto leading-relaxed outline-none focus-visible:outline-2 focus-visible:outline-accent ${
            full
              ? 'min-h-0 flex-1'
              : 'h-[70vh] min-h-80 rounded-lg border border-zinc-200 dark:border-zinc-800'
          } ${
            comic
              ? 'bg-zinc-100 p-2 dark:bg-zinc-900'
              : `px-5 py-4 sm:px-10 ${THEME_CLASS[settings.theme]}`
          }`}
          style={comic ? undefined : { fontSize: FONT_SIZES[settings.fontSize] }}
        >
          <div className={comic ? 'mx-auto max-w-4xl' : 'mx-auto max-w-[40em]'}>
            <BlockView
              key={section}
              blocks={doc.sections[section].blocks}
              resources={doc.resources}
              scrollRoot={surface}
              minBlock={start.block}
              fitImages={comic}
            />
          </div>
        </div>
      )}
    </ReaderFrame>
  );
}
