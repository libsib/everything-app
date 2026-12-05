import { useRouterState } from '@tanstack/react-router';
import { useEffect, useRef, type ReactNode } from 'react';

import { recordWebOutput, toolIdFromWebPath } from '../../lib/history';
import type { PdfFilesResult } from '../../lib/pdf';
import { Icon } from '../Icon';
import { Button, Card, downloadBlob, formatBytes } from '../ui';

/** The check mark, title and subtitle at the top of a result card. */
function ResultHeader({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Icon
        name="check-circle-outline"
        size={28}
        className="shrink-0 text-zinc-700 dark:text-zinc-300"
      />
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold">{title}</h3>
        {subtitle ? (
          <p className="text-sm [overflow-wrap:anywhere] text-zinc-500 dark:text-zinc-400">
            {subtitle}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** A finished file: what it is, optional details (`children`) and a button to save it. */
export function DownloadCard({
  title,
  subtitle,
  blob,
  name,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  blob: Blob;
  name: string;
  children?: ReactNode;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const recordedRef = useRef<WeakSet<Blob>>(new WeakSet());

  useEffect(() => {
    if (recordedRef.current.has(blob)) return;
    recordedRef.current.add(blob);
    void recordWebOutput({
      blob,
      name,
      toolId: toolIdFromWebPath(pathname),
    });
  }, [blob, name, pathname]);

  return (
    <Card aria-live="polite">
      <ResultHeader title={title} subtitle={subtitle} />
      {children}
      <div>
        <Button icon="download" onClick={() => downloadBlob(blob, name)}>
          <span className="max-w-[16rem] truncate sm:max-w-md">Download {name}</span>
        </Button>
      </div>
    </Card>
  );
}

/**
 * The "done" state of a PDF job (`PdfFilesResult`): one download button, or a list plus
 * "Download all as zip".
 */
export function PdfResult({ title, result }: { title: string; result: PdfFilesResult }) {
  const { files, zip } = result;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const recordedRef = useRef<WeakSet<Blob>>(new WeakSet());

  useEffect(() => {
    if (files.length <= 1) return;
    const toolId = toolIdFromWebPath(pathname);
    for (const file of files) {
      if (recordedRef.current.has(file.blob)) continue;
      recordedRef.current.add(file.blob);
      void recordWebOutput({ blob: file.blob, name: file.name, toolId });
    }
  }, [files, pathname]);

  const single = files.length === 1 ? files[0] : null;
  if (single) {
    return (
      <DownloadCard
        title={title}
        subtitle={`${single.name} · ${formatBytes(single.blob.size)}`}
        blob={single.blob}
        name={single.name}
      />
    );
  }
  return (
    <Card aria-live="polite">
      <ResultHeader title={title} subtitle={`${files.length} files`} />
      {zip ? (
        <div>
          <Button icon="folder-zip-outline" onClick={() => downloadBlob(zip.blob, zip.name)}>
            Download all as zip ({formatBytes(zip.blob.size)})
          </Button>
        </div>
      ) : null}
      <ul className="flex max-h-96 flex-col divide-y divide-zinc-200 overflow-auto rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {files.map((f) => (
          <li key={f.name} className="flex items-center gap-3 px-3 py-2">
            <Icon name="file-pdf-box" size={22} className="shrink-0 text-zinc-400" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium" title={f.name}>
                {f.name}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{formatBytes(f.blob.size)}</p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon="download"
              aria-label={`Download ${f.name}`}
              onClick={() => downloadBlob(f.blob, f.name)}
            >
              Download
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
