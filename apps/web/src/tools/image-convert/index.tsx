import {
  FORMAT_OPTIONS,
  MAX_EDGE_OPTIONS,
  maxEdgePx,
  QUALITY_OPTIONS,
  qualityValue,
  type ImageFormat,
  type MaxEdgeOption,
  type QualityOption,
} from '@everything/media/image/convert';
import { percentSaved } from '@everything/shared';
import { useState } from 'react';

import { HeicNote, ImageResults } from '../../components/image/ImageResults';
import { BusyCard } from '../../components/pdf-preview/JobCards';
import { Button, Chips, ErrorNote, FileDrop, Note, Segmented } from '../../components/ui';
import { useHandoff } from '../../lib/handoff';
import { IMAGE_ACCEPT, isHeicFile, plural, sizeChange } from '../../lib/imageFiles';
import { useWebpSupport } from '../../lib/useWebpSupport';
import { useWorkerTask } from '../../lib/useWorkerTask';
import type { ConvertJob, ConvertResult } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'image-convert' });

export default function ImageConvertTool() {
  const handed = useHandoff('image-convert');
  const [files, setFiles] = useState<File[]>(handed);
  const [format, setFormat] = useState<ImageFormat>('jpeg');
  const [maxEdge, setMaxEdge] = useState<MaxEdgeOption>('orig');
  const [quality, setQuality] = useState<QualityOption>('balanced');
  const webp = useWebpSupport();
  const task = useWorkerTask<ConvertJob, ConvertResult, number>(createWorker);
  const { busy, status } = task;

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      task.reset();
    };

  // Hide WebP where the browser can't encode it (Safari); fall back to JPEG if it was chosen.
  const formats = FORMAT_OPTIONS.filter((f) => f.value !== 'webp' || webp !== false);
  const outFormat = format === 'webp' && webp === false ? 'jpeg' : format;

  const run = () =>
    void task.run({
      files,
      format: outFormat,
      maxEdge: maxEdgePx(maxEdge),
      quality: qualityValue(quality),
    });

  const result = status.state === 'done' ? status.result : null;
  const shrank = result ? result.afterBytes < result.beforeBytes : false;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Resize, compress or convert photos to JPEG, WebP or PNG.
      </p>

      <FileDrop
        files={files}
        onChange={change(setFiles)}
        accept={IMAGE_ACCEPT}
        multiple
        disabled={busy}
        label="Drop photos"
        hint="JPEG, PNG, WebP, GIF… as many as you like"
      />
      <HeicNote count={files.filter(isHeicFile).length} />

      {files.length > 0 ? (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Format</span>
            <Segmented
              label="Format"
              options={formats}
              value={outFormat}
              onChange={change(setFormat)}
              disabled={busy}
            />
            {webp === false ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                This browser can’t save WebP, so it isn’t offered.
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Max dimension
            </span>
            <Chips
              label="Max dimension"
              options={MAX_EDGE_OPTIONS}
              value={maxEdge}
              onChange={change(setMaxEdge)}
              disabled={busy}
            />
          </div>

          {outFormat !== 'png' ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Quality</span>
              <Segmented
                label="Quality"
                options={QUALITY_OPTIONS}
                value={quality}
                onChange={change(setQuality)}
                disabled={busy}
              />
            </div>
          ) : null}

          {busy ? (
            <BusyCard
              label="Converting…"
              value={status.state === 'running' ? status.progress : null}
              onCancel={task.cancel}
            />
          ) : (
            <Button block icon="image-edit-outline" onClick={run}>
              Convert {plural(files.length, 'image')}
            </Button>
          )}
        </>
      ) : null}

      {result ? (
        <ImageResults
          title={
            shrank
              ? `${percentSaved(result.beforeBytes, result.afterBytes)}% smaller`
              : `Done (${plural(result.files.length, 'image')})`
          }
          subtitle={sizeChange(result.beforeBytes, result.afterBytes)}
          result={result}
        >
          {result.failed.length > 0 ? (
            <Note tone="warning" icon="alert-outline">
              Skipped {plural(result.failed.length, 'file')}:{' '}
              {result.failed.map((f) => f.message).join(' ')}
            </Note>
          ) : null}
        </ImageResults>
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
