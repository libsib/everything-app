import {
  ASPECT_PRESETS,
  cropsAway,
  DEFAULT_OPTIONS,
  planFrame,
  ROTATIONS,
  type CropOptions,
  type CropPosition,
  type FitMode,
  type MaxShortSide,
  type PadBackground,
  type Rotation,
} from '@everything/media/ffmpeg/video-crop';
import { useState } from 'react';

import { EngineNote, FfmpegBusy, FfmpegError, MediaResult } from '../../components/media/JobViews';
import { Labelled } from '../../components/media/Labelled';
import { MediaPicker } from '../../components/media/MediaPicker';
import { useMediaFile } from '../../components/media/useMediaFile';
import { Button, Segmented, Toggle } from '../../components/ui';
import { sizeAllowed } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { planCrop } from './lib/plan';

const FITS = [
  { value: 'crop', label: 'Crop', hint: 'Fill the frame' },
  { value: 'pad', label: 'Fit', hint: 'Show everything' },
] as const satisfies readonly { value: FitMode; label: string; hint: string }[];

const BACKGROUNDS = [
  { value: 'blur', label: 'Blur' },
  { value: 'black', label: 'Black' },
  { value: 'white', label: 'White' },
] as const satisfies readonly { value: PadBackground; label: string }[];

const ROTATION_OPTIONS = ROTATIONS.map((r) => ({ value: String(r), label: `${r}°` }));

const QUALITY = [
  { value: '1080', label: '1080p' },
  { value: '720', label: '720p', hint: 'Faster' },
] as const;

export default function VideoCropTool() {
  const media = useMediaFile();
  const { file, ready } = media;
  const [o, setO] = useState<CropOptions>(DEFAULT_OPTIONS);
  const job = useFfmpegJob<MediaOutput>();
  const { busy, status, reset } = job;

  const set =
    <K extends keyof CropOptions>(key: K) =>
    (value: CropOptions[K]) => {
      setO((prev) => ({ ...prev, [key]: value }));
      reset();
    };

  const display = ready && ready.width > 0 ? { width: ready.width, height: ready.height } : null;
  const frame = display ? planFrame(display, o) : null;
  const away = frame ? cropsAway(frame) : null;
  const positions: { value: CropPosition; label: string }[] =
    away === 'horizontal'
      ? [
          { value: 'start', label: 'Left' },
          { value: 'center', label: 'Center' },
          { value: 'end', label: 'Right' },
        ]
      : [
          { value: 'start', label: 'Top' },
          { value: 'center', label: 'Center' },
          { value: 'end', label: 'Bottom' },
        ];

  const run = () => {
    if (!file || !display) return;
    const plan = planCrop(file, display, o, ready ? ready.durationMs / 1000 : undefined);
    job.run(plan.run, (bytes) => toOutput(plan, bytes));
  };

  return (
    <div className="flex flex-col gap-5">
      <EngineNote />
      <MediaPicker media={media} kind="video" disabled={busy} onPicked={reset} />
      {file && display && frame ? (
        <>
          <Labelled label="Aspect ratio">
            <Segmented
              label="Aspect ratio"
              options={ASPECT_PRESETS}
              value={o.aspect}
              onChange={set('aspect')}
              disabled={busy}
            />
          </Labelled>
          {o.aspect !== 'original' ? (
            <Labelled label="Fit">
              <Segmented
                label="Fit"
                options={FITS}
                value={o.fit}
                onChange={set('fit')}
                disabled={busy}
              />
            </Labelled>
          ) : null}
          {o.aspect !== 'original' && o.fit === 'pad' ? (
            <Labelled label="Background">
              <Segmented
                label="Background"
                options={BACKGROUNDS}
                value={o.background}
                onChange={set('background')}
                disabled={busy}
              />
            </Labelled>
          ) : null}
          {away ? (
            <Labelled label="Keep">
              <Segmented
                label="Keep"
                options={positions}
                value={o.position}
                onChange={set('position')}
                disabled={busy}
              />
            </Labelled>
          ) : null}
          <Labelled label="Rotate (clockwise)">
            <Segmented
              label="Rotate"
              options={ROTATION_OPTIONS}
              value={String(o.rotation)}
              onChange={(v) => set('rotation')(Number(v) as Rotation)}
              disabled={busy}
            />
          </Labelled>
          <Toggle
            label="Flip horizontally"
            checked={o.flipH}
            onChange={set('flipH')}
            disabled={busy}
          />
          <Toggle
            label="Flip vertically"
            checked={o.flipV}
            onChange={set('flipV')}
            disabled={busy}
          />
          <Labelled label="Quality">
            <Segmented
              label="Quality"
              options={QUALITY}
              value={String(o.maxShortSide) as '1080' | '720'}
              onChange={(v) => set('maxShortSide')(Number(v) as MaxShortSide)}
              disabled={busy}
            />
          </Labelled>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {display.width}×{display.height} → {frame.output.width}×{frame.output.height}
          </p>
          {busy ? (
            <FfmpegBusy status={status} label="Re-encoding video…" onCancel={job.cancel} />
          ) : (
            <Button block icon="crop-rotate" onClick={run} disabled={!sizeAllowed(file.size)}>
              Save video
            </Button>
          )}
        </>
      ) : null}
      {status.state === 'done' && file ? (
        <MediaResult
          output={status.result}
          kind="video"
          inputBytes={file.size}
          title="Video ready"
        />
      ) : null}
      <FfmpegError status={status} />
    </div>
  );
}
