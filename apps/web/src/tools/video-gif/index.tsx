import {
  estimateGifBytes,
  FPS,
  LENGTHS,
  WIDTHS,
  type FpsValue,
  type LengthValue,
  type WidthValue,
} from '@everything/media/video/gif';
import { formatTimestamp } from '@everything/shared';
import { useState } from 'react';

import { EngineNote, FfmpegBusy, FfmpegError, MediaResult } from '../../components/media/JobViews';
import { Labelled } from '../../components/media/Labelled';
import { MediaPicker } from '../../components/media/MediaPicker';
import { TimeField } from '../../components/media/TimeField';
import { useMediaFile } from '../../components/media/useMediaFile';
import { Button, formatBytes, Segmented } from '../../components/ui';
import { sizeAllowed } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { gifClipSec, planGif } from './lib/plan';

export default function VideoGifTool() {
  const media = useMediaFile();
  const { file, ready } = media;
  const [startMs, setStartMs] = useState(0);
  const [length, setLength] = useState<LengthValue>('3');
  const [width, setWidth] = useState<WidthValue>('480');
  const [fps, setFps] = useState<FpsValue>('10');
  const job = useFfmpegJob<MediaOutput>();
  const { busy, status } = job;
  const reset = job.reset;

  const clipSec = ready ? gifClipSec(startMs, Number(length), ready.durationMs) : 0;
  const outWidth = Number(width);
  const outHeight =
    ready && ready.width > 0
      ? Math.round((outWidth * ready.height) / ready.width / 2) * 2
      : outWidth;
  const estimate = estimateGifBytes(outWidth, outHeight, Number(fps), clipSec);

  const setStart = (ms: number) => {
    const max = Math.max(0, (ready?.durationMs ?? 0) - 200);
    const next = Math.min(max, Math.max(0, ms));
    setStartMs(next);
    media.seek(next);
    reset();
  };

  const run = () => {
    if (!file || clipSec <= 0) return;
    const plan = planGif(file, {
      startSec: startMs / 1000,
      durationSec: clipSec,
      width: outWidth,
      fps: Number(fps),
    });
    job.run(plan.run, (bytes) => toOutput(plan, bytes));
  };

  return (
    <div className="flex flex-col gap-5">
      <EngineNote />
      <MediaPicker
        media={media}
        kind="video"
        disabled={busy}
        onPicked={() => {
          setStartMs(0);
          reset();
        }}
      />

      {file && ready ? (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <TimeField label="Start" valueMs={startMs} onCommit={setStart} disabled={busy} />
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => setStart(media.currentMs)}
            >
              Start at current frame
            </Button>
          </div>
          <input
            type="range"
            aria-label="Start time"
            min={0}
            max={Math.max(0, ready.durationMs - 200)}
            step={100}
            value={startMs}
            disabled={busy}
            onChange={(e) => setStart(Number(e.target.value))}
            className="w-full accent-indigo-600"
          />
          <Labelled label="Length">
            <Segmented
              label="Length"
              options={LENGTHS}
              value={length}
              onChange={(v) => {
                setLength(v);
                reset();
              }}
              disabled={busy}
            />
          </Labelled>
          <Labelled label="Size">
            <Segmented
              label="Size"
              options={WIDTHS}
              value={width}
              onChange={(v) => {
                setWidth(v);
                reset();
              }}
              disabled={busy}
            />
          </Labelled>
          <Labelled label="Frame rate">
            <Segmented
              label="Frame rate"
              options={FPS}
              value={fps}
              onChange={(v) => {
                setFps(v);
                reset();
              }}
              disabled={busy}
            />
          </Labelled>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {formatTimestamp(startMs)} – {formatTimestamp(startMs + clipSec * 1000)} · {outWidth}×
            {outHeight} · about {formatBytes(estimate)}
          </p>
          {busy ? (
            <FfmpegBusy status={status} label="Making the GIF…" onCancel={job.cancel} />
          ) : (
            <Button
              block
              icon="file-gif-box"
              onClick={run}
              disabled={clipSec <= 0 || !sizeAllowed(file.size)}
            >
              Make GIF
            </Button>
          )}
        </>
      ) : null}

      {status.state === 'done' && file ? (
        <MediaResult output={status.result} kind="image" inputBytes={file.size} title="GIF ready" />
      ) : null}
      <FfmpegError status={status} />
    </div>
  );
}
