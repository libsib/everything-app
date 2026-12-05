import {
  ASPECT_OPTIONS,
  BACKGROUNDS,
  fitCanvas,
  layoutsFor,
  MAX_PHOTOS,
  MIN_PHOTOS,
  RADIUS_OPTIONS,
  SPACING_OPTIONS,
  swap,
  type AspectId,
  type Layout,
  type RadiusOption,
  type SpacingOption,
} from '@everything/media/image/collage';
import { formatBytes } from '@everything/shared';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { HeicNote, ImageResults } from '../../components/image/ImageResults';
import { BusyCard } from '../../components/pdf-preview/JobCards';
import { Button, Chips, ErrorNote, FileDrop, Note, Segmented } from '../../components/ui';
import { IMAGE_ACCEPT, isHeicFile, type ImageOutput } from '../../lib/imageFiles';
import { useWorkerTask } from '../../lib/useWorkerTask';
import { collageRects, drawCollage, type CollagePhoto } from './lib/draw';
import { usePreviews } from './usePreviews';
import type { CollageJob } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'image-collage' });

const PREVIEW_MAX_HEIGHT = 460;

export default function ImageCollageTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [trimmed, setTrimmed] = useState(false);
  const [layoutId, setLayoutId] = useState('');
  const [aspect, setAspect] = useState<AspectId>('1:1');
  const [gap, setGap] = useState<SpacingOption>('8');
  const [corner, setCorner] = useState<RadiusOption>('0');
  const [background, setBackground] = useState<string>(BACKGROUNDS[0].value);
  const [selected, setSelected] = useState<number | null>(null);
  const previews = usePreviews(files);
  const task = useWorkerTask<CollageJob, ImageOutput, number>(createWorker);
  const { busy, status } = task;

  const layouts = layoutsFor(files.length);
  const layout = layouts.find((l) => l.id === layoutId) ?? layouts[0];
  const style = { spacing: Number(gap), radius: Number(corner), background };
  const failed = files.flatMap((f) => {
    const p = previews.get(f);
    return p && 'error' in p ? [p.error] : [];
  });

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      task.reset();
    };

  const setPhotos = (next: File[]) => {
    setTrimmed(next.length > MAX_PHOTOS);
    setFiles(next.slice(0, MAX_PHOTOS));
    setSelected(null);
    task.reset();
  };

  const onCell = (i: number) => {
    if (selected === null) setSelected(i);
    else {
      if (selected !== i) {
        setFiles(swap(files, selected, i));
        task.reset();
      }
      setSelected(null);
    }
  };

  const run = () => {
    if (!layout) return;
    setSelected(null);
    void task.run({ files, cells: [...layout.cells], aspect, style });
  };

  const result = status.state === 'done' ? status.result : null;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Put {MIN_PHOTOS} to {MAX_PHOTOS} photos into one image, with a layout, spacing, rounded
        corners and a background colour.
      </p>

      <FileDrop
        files={files}
        onChange={setPhotos}
        accept={IMAGE_ACCEPT}
        multiple
        reorderable
        disabled={busy}
        label="Drop photos"
        hint={`${MIN_PHOTOS} to ${MAX_PHOTOS} photos`}
        describe={(_, i) => `Cell ${i + 1}`}
      />
      <HeicNote count={files.filter(isHeicFile).length} />
      {trimmed ? (
        <Note>A collage holds up to {MAX_PHOTOS} photos; the rest were left out.</Note>
      ) : null}
      {files.length === 1 ? <Note>Add at least one more photo.</Note> : null}
      {failed.length > 0 ? <ErrorNote>{failed.join(' ')}</ErrorNote> : null}

      {layout ? (
        <>
          <CollagePreview
            files={files}
            previews={previews}
            layout={layout}
            aspect={aspect}
            style={style}
            selected={selected}
            onCell={onCell}
            disabled={busy}
          />
          <p className="text-center text-sm text-zinc-500 dark:text-zinc-400">
            {selected === null
              ? 'Tap a photo, then another, to swap them.'
              : `Photo ${selected + 1} selected: tap another to swap.`}
          </p>
          {selected !== null ? (
            <div className="flex justify-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon="delete-outline"
                onClick={() => setPhotos(files.filter((_, i) => i !== selected))}
              >
                Remove photo {selected + 1}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
                Cancel
              </Button>
            </div>
          ) : null}

          <LayoutPicker
            layouts={layouts}
            value={layout.id}
            onChange={change(setLayoutId)}
            disabled={busy}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Shape</span>
              <Segmented
                label="Shape"
                options={ASPECT_OPTIONS}
                value={aspect}
                onChange={change(setAspect)}
                disabled={busy}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Spacing</span>
              <Chips
                label="Spacing"
                options={SPACING_OPTIONS}
                value={gap}
                onChange={change(setGap)}
                disabled={busy}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Corner radius
              </span>
              <Chips
                label="Corner radius"
                options={RADIUS_OPTIONS}
                value={corner}
                onChange={change(setCorner)}
                disabled={busy}
              />
            </div>
            <Swatches value={background} onChange={change(setBackground)} disabled={busy} />
          </div>

          {busy ? (
            <BusyCard
              label="Creating collage…"
              value={status.state === 'running' ? status.progress : null}
              onCancel={task.cancel}
            />
          ) : (
            <Button block icon="view-dashboard-outline" onClick={run}>
              Create collage
            </Button>
          )}
        </>
      ) : null}

      {result ? (
        <ImageResults
          title="Collage ready"
          subtitle={`${result.width}×${result.height} · ${formatBytes(result.blob.size)}`}
          result={{ files: [result] }}
        />
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}

type PreviewProps = {
  files: readonly File[];
  previews: ReturnType<typeof usePreviews>;
  layout: Layout;
  aspect: AspectId;
  style: { spacing: number; radius: number; background: string };
  selected: number | null;
  onCell: (index: number) => void;
  disabled?: boolean;
};

/** The collage drawn on a canvas at screen size, with a button over each cell. */
function CollagePreview({
  files,
  previews,
  layout,
  aspect,
  style,
  selected,
  onCell,
  disabled,
}: PreviewProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  const size = fitCanvas(aspect, boxWidth, PREVIEW_MAX_HEIGHT);
  const w = Math.floor(size.width);
  const h = Math.floor(size.height);
  const { spacing, radius, background } = style;

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || w <= 0 || h <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    ctx.imageSmoothingQuality = 'high';
    const photos: CollagePhoto[] = files.map((f) => {
      const p = previews.get(f);
      return p && 'bitmap' in p ? { source: p.bitmap, width: p.width, height: p.height } : null;
    });
    drawCollage(
      ctx,
      el.width,
      el.height,
      layout.cells,
      photos,
      { spacing, radius, background },
      '#a1a1aa',
    );
  }, [files, previews, layout, w, h, spacing, radius, background]);

  const rects = collageRects(layout.cells, w, h, spacing, radius);

  return (
    <div ref={wrap} className="flex w-full justify-center">
      <div className="relative" style={{ width: w, height: h }}>
        <canvas
          ref={canvas}
          aria-hidden="true"
          className="block rounded-lg shadow-sm"
          style={{ width: w, height: h }}
        />
        {rects.map(({ rect, radius: r }, i) => (
          <button
            key={i}
            type="button"
            disabled={disabled}
            aria-label={`Photo ${i + 1}: ${files[i]?.name ?? ''}`}
            aria-pressed={selected === i}
            onClick={() => onCell(i)}
            className={`absolute outline-none focus-visible:ring-4 focus-visible:ring-indigo-400 ${
              selected === i ? 'ring-4 ring-indigo-500' : ''
            }`}
            style={{
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
              borderRadius: r,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function LayoutPicker({
  layouts,
  value,
  onChange,
  disabled,
}: {
  layouts: readonly Layout[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Layout</span>
      <div role="radiogroup" aria-label="Layout" className="flex flex-wrap gap-2">
        {layouts.map((l) => {
          const active = l.id === value;
          return (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={l.label}
              title={l.label}
              disabled={disabled}
              onClick={() => onChange(l.id)}
              className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-xs font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 disabled:opacity-60 ${
                active
                  ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300'
                  : 'border-zinc-300 text-zinc-600 hover:border-zinc-400 dark:border-zinc-700 dark:text-zinc-400'
              }`}
            >
              <svg viewBox="0 0 40 40" className="size-10" aria-hidden="true">
                {l.cells.map((c, i) => (
                  <rect
                    key={i}
                    x={c.x * 40 + 1}
                    y={c.y * 40 + 1}
                    width={Math.max(0, c.w * 40 - 2)}
                    height={Math.max(0, c.h * 40 - 2)}
                    rx={2}
                    className={active ? 'fill-indigo-500' : 'fill-zinc-400 dark:fill-zinc-600'}
                  />
                ))}
              </svg>
              {l.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Swatches({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (color: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Background</span>
      <div role="radiogroup" aria-label="Background" className="flex flex-wrap items-center gap-2">
        {BACKGROUNDS.map((b) => {
          const active = b.value === value;
          return (
            <button
              key={b.value}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={b.label}
              title={b.label}
              disabled={disabled}
              onClick={() => onChange(b.value)}
              className={`size-9 rounded-full border border-zinc-300 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 dark:border-zinc-600 ${
                active ? 'ring-2 ring-indigo-600 ring-offset-2 dark:ring-offset-zinc-950' : ''
              }`}
              style={{ backgroundColor: b.value }}
            />
          );
        })}
        <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
          <input
            type="color"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            className="size-9 cursor-pointer rounded-full border border-zinc-300 bg-transparent dark:border-zinc-600"
          />
          Custom
        </label>
      </div>
    </div>
  );
}
