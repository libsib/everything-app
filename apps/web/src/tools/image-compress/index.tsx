import {
  clampQualityPct,
  COMPRESS_FORMAT_OPTIONS,
  COMPRESS_PRESETS,
  compressFormat,
  DEFAULT_QUALITY_PCT,
  MAX_EDGE_OPTIONS,
  MAX_QUALITY_PCT,
  maxEdgePx,
  MIN_QUALITY_PCT,
  presetForPct,
  qualityApplies,
  qualityFromPct,
  sourceFormat,
  type CompressFormat,
  type MaxEdgeOption,
} from '@everything/media/image/compress';
import { useEffect, useState } from 'react';

import { HeicNote, ImageResults } from '../../components/image/ImageResults';
import { JobProgress } from '../../components/pdf';
import {
  Button,
  Card,
  Chips,
  ErrorNote,
  FileDrop,
  formatBytes,
  Note,
  Segmented,
  Select,
  type ChipOption,
} from '../../components/ui';
import { IMAGE_ACCEPT, isHeicFile, plural, sizeChange } from '../../lib/imageFiles';
import { useWebpSupport } from '../../lib/useWebpSupport';
import { useWorkerJob } from '../../lib/useWorkerJob';
import { CompareSlider } from './CompareSlider';
import type { CompressJob, CompressResult, CompressSettings } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'image-compress' });

/** Wait this long after the last change before re-encoding the preview. */
const PREVIEW_DELAY_MS = 250;

export default function ImageCompressTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [selected, setSelected] = useState(0);
  const [qualityPct, setQualityPct] = useState(DEFAULT_QUALITY_PCT);
  const [format, setFormat] = useState<CompressFormat>('keep');
  const [maxEdge, setMaxEdge] = useState<MaxEdgeOption>('orig');
  const webp = useWebpSupport();
  const preview = useWorkerJob<CompressJob, CompressResult, number>(createWorker);
  const batch = useWorkerJob<CompressJob, CompressResult, number>(createWorker);
  const busy = batch.busy;

  const current = files[Math.min(selected, files.length - 1)] ?? null;
  const settings: CompressSettings = {
    quality: qualityFromPct(qualityPct),
    format,
    maxEdge: maxEdgePx(maxEdge),
    canWebp: webp === true,
  };
  const { quality, maxEdge: edgePx, canWebp } = settings;

  // Live preview: re-encode the selected photo shortly after the settings settle.
  const runPreview = preview.run;
  const ready = webp !== null;
  useEffect(() => {
    if (!current || !ready) return;
    const timer = setTimeout(() => {
      void runPreview({
        kind: 'preview',
        file: current,
        settings: { quality, format, maxEdge: edgePx, canWebp },
      });
    }, PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [current, quality, format, edgePx, canWebp, ready, runPreview]);

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      batch.cancel();
    };

  const onFiles = (next: File[]) => {
    setFiles(next);
    setSelected((i) => Math.max(0, Math.min(i, next.length - 1)));
    batch.cancel();
  };

  const outFormat = current
    ? compressFormat(format, sourceFormat(current.name, current.type), canWebp)
    : 'jpeg';
  const formats = COMPRESS_FORMAT_OPTIONS.filter((f) => f.value !== 'webp' || webp !== false);
  const presetChips: ChipOption<string>[] = COMPRESS_PRESETS.map((p) => ({
    value: p.value,
    label: `${p.label} · ${p.hint}`,
  }));

  const previewItem =
    preview.status.state === 'done' && preview.status.result.kind === 'preview'
      ? preview.status.result.item
      : null;
  const result =
    batch.status.state === 'done' && batch.status.result.kind === 'batch'
      ? batch.status.result
      : null;
  const kept = result ? result.items.filter((i) => i.keptOriginal).length : 0;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Make photos smaller with a quality slider. Compare before and after, then download one by
        one or all as a zip.
      </p>

      <FileDrop
        files={files}
        onChange={onFiles}
        accept={IMAGE_ACCEPT}
        multiple
        disabled={busy}
        label="Drop photos"
        hint="JPEG, PNG, WebP, GIF… as many as you like"
      />
      <HeicNote count={files.filter(isHeicFile).length} />

      {current ? (
        <>
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Quality</span>
              <span className="font-semibold tabular-nums">
                {qualityApplies(outFormat) ? `${qualityPct}%` : 'Lossless'}
              </span>
            </div>
            <input
              type="range"
              aria-label="Quality"
              aria-valuetext={`${qualityPct}%`}
              min={MIN_QUALITY_PCT}
              max={MAX_QUALITY_PCT}
              step={1}
              value={qualityPct}
              disabled={busy}
              onChange={(e) => change(setQualityPct)(clampQualityPct(Number(e.target.value)))}
              className="w-full accent-accent"
            />
            <Chips
              label="Quality presets"
              options={presetChips}
              value={presetForPct(qualityPct) ?? ''}
              onChange={(v) => {
                const p = COMPRESS_PRESETS.find((x) => x.value === v);
                if (p) change(setQualityPct)(p.pct);
              }}
              disabled={busy}
            />
            {!qualityApplies(outFormat) ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                PNG is lossless, so quality doesn’t apply. Pick JPEG or WebP, or a smaller max
                dimension, to shrink it.
              </p>
            ) : (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Lower is smaller. Around 70–80% usually looks the same as the original.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Save as</span>
            <Segmented
              label="Save as"
              options={formats}
              value={format === 'webp' && webp === false ? 'jpeg' : format}
              onChange={change(setFormat)}
              disabled={busy}
            />
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {format === 'keep'
                ? 'JPEG, PNG and WebP stay as they are; other types (GIF, AVIF, HEIC…) become JPEG.'
                : webp === false
                  ? 'This browser can’t save WebP, so it isn’t offered.'
                  : 'Every photo is saved in this format.'}
            </p>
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

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Preview</h3>
              {files.length > 1 ? (
                <Select
                  label="Photo to preview"
                  options={files.map((f, i) => ({ value: String(i), label: f.name }))}
                  value={String(Math.min(selected, files.length - 1))}
                  onChange={(v) => setSelected(Number(v))}
                />
              ) : null}
            </div>
            {previewItem ? (
              <>
                <CompareSlider
                  before={current}
                  after={previewItem.encoded}
                  beforeLabel={`Before · ${formatBytes(current.size)}`}
                  afterLabel={`After · ${formatBytes(previewItem.encoded.size)}`}
                />
                <p className="text-sm text-zinc-600 dark:text-zinc-400" aria-live="polite">
                  {previewItem.keptOriginal
                    ? `Compressed it would be ${formatBytes(previewItem.encoded.size)}, not smaller than the original (${formatBytes(current.size)}), so the original is kept.`
                    : `${sizeChange(current.size, previewItem.encoded.size)} · ${previewItem.width}×${previewItem.height} ${previewItem.format.toUpperCase()}`}
                  {preview.busy ? ' · updating…' : ''}
                </p>
              </>
            ) : preview.status.state === 'error' ? (
              <ErrorNote>{preview.status.message}</ErrorNote>
            ) : (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Making the preview…</p>
            )}
          </Card>

          {busy ? (
            <JobProgress
              label="Compressing…"
              value={batch.status.state === 'running' ? batch.status.progress : null}
              onCancel={batch.cancel}
            />
          ) : (
            <Button
              block
              icon="image-size-select-small"
              onClick={() => void batch.run({ kind: 'batch', files, settings })}
            >
              Compress {plural(files.length, 'image')}
            </Button>
          )}
        </>
      ) : null}

      {result ? (
        <ImageResults
          title={
            result.savedPct > 0
              ? `${result.savedPct}% smaller`
              : `Done (${plural(result.files.length, 'image')})`
          }
          subtitle={sizeChange(result.before, result.after)}
          result={result}
          describe={(i) => {
            const item = result.items[i];
            if (!item) return null;
            return item.keptOriginal ? 'original kept (no gain)' : `−${item.savedPct}%`;
          }}
        >
          {kept > 0 ? (
            <Note icon="information-outline">
              {kept === 1 ? 'One photo' : `${kept} photos`} wouldn’t get smaller with these
              settings, so {kept === 1 ? 'it is' : 'they are'} kept as the original.
            </Note>
          ) : null}
          {result.failed.length > 0 ? (
            <Note tone="warning" icon="alert-outline">
              Skipped {plural(result.failed.length, 'file')}:{' '}
              {result.failed.map((f) => f.message).join(' ')}
            </Note>
          ) : null}
        </ImageResults>
      ) : null}
      {batch.status.state === 'error' ? <ErrorNote>{batch.status.message}</ErrorNote> : null}
    </div>
  );
}
