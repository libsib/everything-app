import {
  FIT_MODE_OPTIONS,
  LETTERBOX_COLORS,
  parseDimension,
  parsePercent,
  PERCENT_OPTIONS,
  RESIZE_MODE_OPTIONS,
  SOCIAL_SIZES,
  socialSizeLabel,
  type FitMode,
  type ResizeMode,
  type SocialSizeId,
} from '@everything/media/image/resize';
import { useState } from 'react';

import { HeicNote, ImageResults } from '../../components/image/ImageResults';
import { JobProgress } from '../../components/pdf';
import {
  Button,
  Chips,
  ErrorNote,
  FileDrop,
  Note,
  Segmented,
  TextInput,
  Toggle,
} from '../../components/ui';
import { IMAGE_ACCEPT, isHeicFile, plural } from '../../lib/imageFiles';
import { usePreviewBitmap } from '../../lib/usePreviewBitmap';
import { useWebpSupport } from '../../lib/useWebpSupport';
import { useWorkerJob } from '../../lib/useWorkerJob';
import { planResize, type ResizeSpec } from './lib/plan';
import { ResizePreview } from './ResizePreview';
import type { ResizeJob, ResizeResult } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'image-resize' });

const SOCIAL_CHIPS = SOCIAL_SIZES.map((s) => ({ value: s.id, label: socialSizeLabel(s) }));
const PERCENT_CHIPS = PERCENT_OPTIONS.map((p) => ({ value: String(p), label: `${p}%` }));

export default function ImageResizeTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<ResizeMode>('social');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [keepAspect, setKeepAspect] = useState(true);
  const [percent, setPercent] = useState('50');
  const [sizeId, setSizeId] = useState<SocialSizeId>('instagram-post');
  const [fit, setFit] = useState<FitMode>('fill');
  const [background, setBackground] = useState<string>(LETTERBOX_COLORS[0].value);
  const webp = useWebpSupport();
  const task = useWorkerJob<ResizeJob, ResizeResult, number>(createWorker);
  const { busy, status } = task;
  const preview = usePreviewBitmap(files[0] ?? null, 720);

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      task.cancel();
    };

  const w = parseDimension(width);
  const h = parseDimension(height);
  const pct = parsePercent(percent);
  const widthError = width.trim() !== '' && w === null ? 'A whole number, 1–8192.' : undefined;
  const heightError = height.trim() !== '' && h === null ? 'A whole number, 1–8192.' : undefined;

  const spec: ResizeSpec | null =
    mode === 'social'
      ? { mode, sizeId, fit, background }
      : mode === 'percent'
        ? pct === null
          ? null
          : { mode, percent: pct }
        : (w === null && h === null) || widthError || heightError
          ? null
          : { mode, width: w, height: h, keepAspect };

  const sample = preview.state === 'ready' ? preview.preview : null;
  const samplePlan =
    sample && spec ? planResize({ width: sample.width, height: sample.height }, spec) : null;

  const run = () => {
    if (!spec || files.length === 0) return;
    void task.run({ files, spec, canWebp: webp === true });
  };

  const result = status.state === 'done' ? status.result : null;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Change the size of photos in pixels or percent, or fit them to social-media sizes. For
        passport photos or a KB limit, use Image size presets.
      </p>

      <FileDrop
        files={files}
        onChange={change(setFiles)}
        accept={IMAGE_ACCEPT}
        multiple
        disabled={busy}
        label="Drop photos"
        hint="JPEG, PNG, WebP… the format is kept (others become JPEG)"
      />
      <HeicNote count={files.filter(isHeicFile).length} />

      {files.length > 0 ? (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Resize by</span>
            <Segmented
              label="Resize by"
              options={RESIZE_MODE_OPTIONS}
              value={mode}
              onChange={change(setMode)}
              disabled={busy}
            />
          </div>

          {mode === 'pixels' ? (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <TextInput
                  label="Width (px)"
                  inputMode="numeric"
                  placeholder={sample ? String(sample.width) : 'e.g. 1080'}
                  value={width}
                  onChange={change(setWidth)}
                  disabled={busy}
                  error={widthError}
                />
                <TextInput
                  label="Height (px)"
                  inputMode="numeric"
                  placeholder={sample ? String(sample.height) : 'auto'}
                  value={height}
                  onChange={change(setHeight)}
                  disabled={busy}
                  error={heightError}
                />
              </div>
              <Toggle
                label="Keep aspect ratio"
                hint={
                  keepAspect
                    ? 'Fill one side and the other follows; fill both to fit inside that box.'
                    : 'The image is stretched to exactly this size.'
                }
                checked={keepAspect}
                onChange={change(setKeepAspect)}
                disabled={busy}
              />
            </div>
          ) : mode === 'percent' ? (
            <div className="flex flex-col gap-3">
              <Chips
                label="Scale"
                options={PERCENT_CHIPS}
                value={percent}
                onChange={change(setPercent)}
                disabled={busy}
              />
              <TextInput
                label="Scale (%)"
                inputMode="decimal"
                value={percent}
                onChange={change(setPercent)}
                disabled={busy}
                error={percent.trim() !== '' && pct === null ? 'Between 1 and 400.' : undefined}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Size</span>
                <Chips
                  label="Social size"
                  options={SOCIAL_CHIPS}
                  value={sizeId}
                  onChange={change(setSizeId)}
                  disabled={busy}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Other shapes
                </span>
                <Segmented
                  label="Other shapes"
                  options={FIT_MODE_OPTIONS}
                  value={fit}
                  onChange={change(setFit)}
                  disabled={busy}
                />
              </div>
              {fit === 'fit' ? (
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Border colour
                  </span>
                  <Chips
                    label="Border colour"
                    options={LETTERBOX_COLORS}
                    value={background}
                    onChange={change(setBackground)}
                    disabled={busy}
                  />
                </div>
              ) : null}
            </div>
          )}

          {sample && samplePlan ? (
            samplePlan.ok ? (
              <ResizePreview
                bitmap={sample.bitmap}
                src={{ width: sample.width, height: sample.height }}
                plan={samplePlan}
                background={spec?.mode === 'social' ? spec.background : null}
                caption={`${files[0].name}: ${sample.width}×${sample.height} → ${samplePlan.target.width}×${samplePlan.target.height}${files.length > 1 ? ' (first photo)' : ''}`}
              />
            ) : (
              <Note tone="warning" icon="alert-outline">
                {samplePlan.message}
              </Note>
            )
          ) : null}
          {preview.state === 'error' ? <ErrorNote>{preview.message}</ErrorNote> : null}

          {busy ? (
            <JobProgress
              label="Resizing…"
              value={status.state === 'running' ? status.progress : null}
              onCancel={task.cancel}
            />
          ) : (
            <Button block icon="resize" disabled={!spec} onClick={run}>
              Resize {plural(files.length, 'image')}
            </Button>
          )}
        </>
      ) : null}

      {result ? (
        <ImageResults title={`Resized ${plural(result.files.length, 'image')}`} result={result}>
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
