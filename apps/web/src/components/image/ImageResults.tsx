import { useRouterState } from '@tanstack/react-router';
import { useEffect, useRef, type ReactNode } from 'react';

import { recordWebOutput, toolIdFromWebPath } from '../../lib/history';
import type { ImageOutputs } from '../../lib/imageFiles';
import { Icon } from '../Icon';
import { BlobImage } from '../pdf';
import { Button, Card, downloadBlob, formatBytes, Note } from '../ui';

type Props = {
  title: string;
  subtitle?: ReactNode;
  result: ImageOutputs;
  /** Extra lines under the header (e.g. "missed the target" notes). */
  children?: ReactNode;
  /** Per-file extra text, e.g. "Above 50 KB". */
  describe?: (index: number) => ReactNode;
};

/**
 * The "done" state of an image tool: each output with a thumbnail and its own download
 * button, plus "Download all as zip" when there are several.
 */
export function ImageResults({ title, subtitle, result, children, describe }: Props) {
  const { files, zip } = result;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const recordedRef = useRef<WeakSet<Blob>>(new WeakSet());

  useEffect(() => {
    const toolId = toolIdFromWebPath(pathname);
    for (const file of files) {
      if (recordedRef.current.has(file.blob)) continue;
      recordedRef.current.add(file.blob);
      void recordWebOutput({ blob: file.blob, name: file.name, toolId });
    }
  }, [files, pathname]);

  return (
    <Card aria-live="polite">
      <div className="flex items-center gap-3">
        <Icon
          name="check-circle-outline"
          size={28}
          className="shrink-0 text-zinc-700 dark:text-zinc-300"
        />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{title}</h3>
          {subtitle ? <p className="text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p> : null}
        </div>
      </div>
      {children}
      {zip ? (
        <div>
          <Button icon="folder-zip-outline" onClick={() => downloadBlob(zip.blob, zip.name)}>
            Download all as zip ({formatBytes(zip.blob.size)})
          </Button>
        </div>
      ) : null}
      <ul className="flex max-h-[28rem] flex-col divide-y divide-zinc-200 overflow-auto rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {files.map((f, i) => (
          <li key={f.name} className="flex items-center gap-3 px-3 py-2">
            <BlobImage
              blob={f.blob}
              alt=""
              className="size-12 shrink-0 rounded-lg border border-zinc-200 bg-zinc-50 object-cover dark:border-zinc-800 dark:bg-zinc-900"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium" title={f.name}>
                {f.name}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {[f.width && f.height ? `${f.width}×${f.height}` : '', formatBytes(f.blob.size)]
                  .filter(Boolean)
                  .join(' · ')}
                {describe?.(i) ? <> · {describe(i)}</> : null}
              </p>
            </div>
            <Button
              variant={files.length === 1 ? 'primary' : 'secondary'}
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

/** Shown when HEIC photos are picked in a browser that likely can't open them. */
export function HeicNote({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <Note tone="warning" icon="alert-outline">
      {count === 1 ? 'One photo is' : `${count} photos are`} HEIC. Most browsers other than Safari
      can’t open HEIC, so {count === 1 ? 'it' : 'they'} may fail. Convert to JPEG first, or use the
      Everything app.
    </Note>
  );
}
