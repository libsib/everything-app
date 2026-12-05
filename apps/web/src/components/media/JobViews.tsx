import { percentSaved } from '@everything/shared';
import type { ReactNode } from 'react';

import { checkInputSize, ENGINE_MB } from '../../lib/ffmpeg/paths';
import type { EngineStage, MediaOutput } from '../../lib/ffmpeg/types';
import type { FfmpegStatus } from '../../lib/ffmpeg/useFfmpegJob';
import { BlobImage } from '../pdf/BlobImage';
import { JobProgress } from '../pdf/JobProgress';
import { DownloadCard } from '../pdf/PdfResult';
import { ErrorNote, formatBytes, Note } from '../ui';
import { BlobMedia } from './MediaPlayer';

/** What the browser version is: local FFmpeg, a one-time engine download, slower than the app. */
export function EngineNote() {
  return (
    <Note icon="memory">
      Runs FFmpeg inside this page. The first run downloads the video engine (~{ENGINE_MB} MB, once)
      from this site; your files never leave your device. The browser version is much slower than
      the Android app, so it suits short clips best.
    </Note>
  );
}

/** Warning or refusal for big inputs. Returns null when the size is fine. */
export function SizeNote({ bytes }: { bytes: number }) {
  const check = checkInputSize(bytes);
  if (check.kind === 'ok') return null;
  return check.kind === 'warn' ? (
    <Note tone="warning" icon="alert-outline">
      {check.message}
    </Note>
  ) : (
    <ErrorNote>{check.message}</ErrorNote>
  );
}

const STAGE_LABEL: Record<EngineStage, string> = {
  engine: `Loading video engine (~${ENGINE_MB} MB, once)…`,
  probe: 'Reading the file…',
  measure: 'Measuring loudness…',
  work: '',
};

/** Progress of an FFmpeg job, with Cancel. `label` describes the work stage. */
export function FfmpegBusy<R>({
  status,
  label,
  onCancel,
}: {
  status: FfmpegStatus<R>;
  label: string;
  onCancel: () => void;
}) {
  if (status.state !== 'running') return null;
  return (
    <JobProgress
      label={status.stage === 'work' ? label : STAGE_LABEL[status.stage]}
      value={status.progress}
      onCancel={onCancel}
    />
  );
}

/** A finished file: preview, size before → after, and a download button. */
export function MediaResult({
  output,
  kind,
  inputBytes,
  title,
  children,
}: {
  output: MediaOutput;
  kind: 'video' | 'audio' | 'image';
  /** Total input size, for the comparison. */
  inputBytes: number;
  title?: string;
  children?: ReactNode;
}) {
  const saved = percentSaved(inputBytes, output.blob.size);
  return (
    <DownloadCard
      title={title ?? 'Done'}
      subtitle={
        <>
          {formatBytes(inputBytes)} → {formatBytes(output.blob.size)}
          {saved > 0 ? ` · ${saved}% smaller` : saved < 0 ? ` · ${-saved}% larger` : ''}
        </>
      }
      blob={output.blob}
      name={output.name}
    >
      {kind === 'image' ? (
        <BlobImage blob={output.blob} alt="Result" className="max-h-[50vh] w-auto rounded-lg" />
      ) : (
        <BlobMedia blob={output.blob} kind={kind} />
      )}
      {children}
    </DownloadCard>
  );
}

/** The error of a failed job, if any. */
export function FfmpegError<R>({ status }: { status: FfmpegStatus<R> }) {
  return status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null;
}
