import {
  centeredCrop,
  IDENTITY,
  orientedSize,
  rotateBy,
  type CropRect,
  type Transform,
} from '@everything/media/image/edit';
import { formatBytes } from '@everything/shared';
import { useState } from 'react';

import { HeicNote, ImageResults } from '../../components/image/ImageResults';
import { BusyCard } from '../../components/pdf-preview/JobCards';
import { Button, Chips, ErrorNote, FileDrop, TextInput, Toggle } from '../../components/ui';
import { IMAGE_ACCEPT, isHeicFile, type ImageOutput } from '../../lib/imageFiles';
import { usePreviewBitmap, type PreviewBitmap } from '../../lib/usePreviewBitmap';
import { useWorkerTask } from '../../lib/useWorkerTask';
import { CropCanvas } from './CropCanvas';
import {
  CROP_OPTIONS,
  cropRatio,
  editedName,
  editFormat,
  outputSize,
  typeDimension,
  type CropMode,
  type ResizeState,
} from './lib/options';
import type { EditJob } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'image-edit' });

export default function ImageEditTool() {
  const [file, setFile] = useState<File | null>(null);
  const preview = usePreviewBitmap(file);

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Crop, rotate, flip or resize a photo. Saving drops its location and camera data.
      </p>
      <FileDrop
        files={file ? [file] : []}
        onChange={(files) => setFile(files[0] ?? null)}
        accept={IMAGE_ACCEPT}
        label="Drop a photo"
        hint="JPEG, PNG, WebP, GIF…"
      />
      <HeicNote count={file && isHeicFile(file) ? 1 : 0} />

      {preview.state === 'loading' ? (
        <p role="status" className="text-sm text-zinc-500 dark:text-zinc-400">
          Opening the photo…
        </p>
      ) : null}
      {preview.state === 'error' ? <ErrorNote>{preview.message}</ErrorNote> : null}
      {/* key: a new photo starts with fresh edits. */}
      {file && preview.state === 'ready' ? (
        <Editor
          key={`${file.name}:${file.size}:${file.lastModified}`}
          file={file}
          preview={preview.preview}
        />
      ) : null}
    </div>
  );
}

const INITIAL_RESIZE: ResizeState = { on: false, width: '', height: '', lock: true };

function Editor({ file, preview }: { file: File; preview: PreviewBitmap }) {
  const [transform, setTransform] = useState<Transform>(IDENTITY);
  const [mode, setMode] = useState<CropMode>('original');
  const [crop, setCrop] = useState<CropRect>(() => centeredCrop(preview.width, preview.height));
  const [resize, setResize] = useState<ResizeState>(INITIAL_RESIZE);
  const task = useWorkerTask<EditJob, ImageOutput, number>(createWorker);
  const { busy, status } = task;

  const ratio = cropRatio(mode);
  const format = editFormat(file.type);
  const size = outputSize(crop, resize);

  /** Any edit clears the last result; a new crop also resets the typed size to match it. */
  const apply = (next: { transform?: Transform; mode?: CropMode; crop?: CropRect }) => {
    task.reset();
    const t = next.transform ?? transform;
    const m = next.mode ?? mode;
    let c = next.crop;
    if (!c) {
      const o = orientedSize(preview.width, preview.height, t.rotation);
      c =
        m === 'free' && !next.transform
          ? { ...crop }
          : centeredCrop(o.width, o.height, cropRatio(m));
    }
    setTransform(t);
    setMode(m);
    setCrop(c);
    // With proportions locked, the typed width stays and the height follows the new crop.
    if (resize.on && resize.lock) setResize(typeDimension(resize, c, 'width', resize.width));
  };

  const save = () => {
    if (!size) return;
    void task.run({
      file,
      transform,
      crop,
      width: size.width,
      height: size.height,
      format,
      name: editedName(file.name, format),
    });
  };

  const result = status.state === 'done' ? status.result : null;

  return (
    <>
      <CropCanvas
        preview={preview}
        transform={transform}
        crop={crop}
        ratio={ratio}
        onCrop={(c) => apply({ crop: c, mode: mode === 'original' ? 'free' : mode })}
        disabled={busy}
      />
      <p className="text-center text-sm text-zinc-500 dark:text-zinc-400">
        {preview.width}×{preview.height} → {size ? `${size.width}×${size.height}` : '…'}
        {' · drag the box or its handles to crop'}
      </p>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Rotate &amp; flip
        </span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Button
            variant="secondary"
            icon="rotate-left"
            disabled={busy}
            onClick={() => apply({ transform: rotateBy(transform, -90) })}
          >
            Left
          </Button>
          <Button
            variant="secondary"
            icon="rotate-right"
            disabled={busy}
            onClick={() => apply({ transform: rotateBy(transform, 90) })}
          >
            Right
          </Button>
          <Button
            variant="secondary"
            icon="flip-horizontal"
            disabled={busy}
            aria-pressed={transform.flipH}
            onClick={() => apply({ transform: { ...transform, flipH: !transform.flipH } })}
          >
            Mirror
          </Button>
          <Button
            variant="secondary"
            icon="flip-vertical"
            disabled={busy}
            aria-pressed={transform.flipV}
            onClick={() => apply({ transform: { ...transform, flipV: !transform.flipV } })}
          >
            Flip
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Crop</span>
        <Chips
          label="Crop"
          options={CROP_OPTIONS}
          value={mode}
          onChange={(m) => apply({ mode: m })}
          disabled={busy}
        />
      </div>

      <div className="flex flex-col gap-3">
        <Toggle
          label="Resize"
          hint="Set the saved image’s size in pixels"
          checked={resize.on}
          disabled={busy}
          onChange={(on) => {
            task.reset();
            setResize({ ...resize, on, width: String(crop.width), height: String(crop.height) });
          }}
        />
        {resize.on ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <TextInput
                label="Width"
                inputMode="numeric"
                value={resize.width}
                disabled={busy}
                onChange={(v) => {
                  task.reset();
                  setResize(typeDimension(resize, crop, 'width', v));
                }}
              />
              <TextInput
                label="Height"
                inputMode="numeric"
                value={resize.height}
                disabled={busy}
                onChange={(v) => {
                  task.reset();
                  setResize(typeDimension(resize, crop, 'height', v));
                }}
              />
            </div>
            <Toggle
              label="Keep proportions"
              checked={resize.lock}
              disabled={busy}
              onChange={(lock) => setResize({ ...resize, lock })}
            />
            {!size ? (
              <p className="text-sm text-red-600 dark:text-red-400" role="alert">
                Enter whole numbers from 1 to 8192.
              </p>
            ) : null}
          </>
        ) : null}
      </div>

      {busy ? (
        <BusyCard label="Saving…" value={null} onCancel={task.cancel} />
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button block icon="content-save-outline" disabled={!size} onClick={save}>
            Save image
          </Button>
          <Button
            variant="secondary"
            icon="undo"
            onClick={() => {
              setResize(INITIAL_RESIZE);
              apply({ transform: IDENTITY, mode: 'original' });
            }}
          >
            Reset
          </Button>
        </div>
      )}

      {result ? (
        <ImageResults
          title={`Saved ${result.width}×${result.height}`}
          subtitle={`${formatBytes(result.blob.size)} · location data removed`}
          result={{ files: [result] }}
        />
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </>
  );
}
