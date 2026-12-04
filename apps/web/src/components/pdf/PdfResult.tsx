import type { PdfFilesResult } from '../../lib/pdf';
import { Icon } from '../Icon';
import { Button, Card, downloadBlob, formatBytes } from '../ui';

type Props = {
  title: string;
  result: PdfFilesResult;
};

/** The "done" state of a PDF tool: one download button, or a list plus "download all". */
export function PdfResult({ title, result }: Props) {
  const { files, zip } = result;
  const single = files.length === 1 ? files[0] : null;
  return (
    <Card aria-live="polite">
      <div className="flex items-center gap-3">
        <Icon
          name="check-circle-outline"
          size={28}
          className="shrink-0 text-emerald-600 dark:text-emerald-400"
        />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{title}</h3>
          <p className="truncate text-sm text-zinc-500 dark:text-zinc-400">
            {single ? `${single.name} · ${formatBytes(single.blob.size)}` : `${files.length} files`}
          </p>
        </div>
      </div>
      {single ? (
        <Button icon="download" onClick={() => downloadBlob(single.blob, single.name)}>
          Download {single.name}
        </Button>
      ) : (
        <>
          {zip ? (
            <Button icon="folder-zip-outline" onClick={() => downloadBlob(zip.blob, zip.name)}>
              Download all as zip ({formatBytes(zip.blob.size)})
            </Button>
          ) : null}
          <ul className="flex max-h-96 flex-col divide-y divide-zinc-200 overflow-auto rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {files.map((f) => (
              <li key={f.name} className="flex items-center gap-3 px-3 py-2">
                <Icon name="file-pdf-box" size={22} className="shrink-0 text-zinc-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={f.name}>
                    {f.name}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {formatBytes(f.blob.size)}
                  </p>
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
        </>
      )}
    </Card>
  );
}
