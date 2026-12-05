import { FRAME_FORMATS, type FrameFormat } from '@everything/media/ffmpeg/frame';
import { formatTimestamp } from '@everything/shared';
import { useState } from 'react';

import { EngineNote, FfmpegBusy, FfmpegError, MediaResult } from '../../components/media/JobViews';
import { Labelled } from '../../components/media/Labelled';
import { MediaPicker } from '../../components/media/MediaPicker';
import { TimeField } from '../../components/media/TimeField';
import { useMediaFile } from '../../components/media/useMediaFile';
import { Button, Segmented } from '../../components/ui';
import { sizeAllowed } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { planFrame, pngToJpeg } from './lib/plan';

const FORMATS = (Object.keys(FRAME_FORMATS) as FrameFormat[]).map((f) => ({
  value: f,
  label: FRAME_FORMATS[f].label,
  hint: f === 'jpeg' ? 'Smaller' : 'Lossless',
}));

export default function VideoFrameTool() {
  const media = useMediaFile();
  const { file, ready, currentMs } = media;
  const [format, setFormat] = useState<FrameFormat>('jpeg');
  const job = useFfmpegJob<MediaOutput>();
  const { busy, status, reset } = job;

  const { seek } = media;

  const run = () => {
    if (!file) return;
    const plan = planFrame(file, currentMs, format);
    job.run(plan.run, async (bytes) => {
      const out = toOutput(plan, bytes);
      return format === 'jpeg' ? { ...out, blob: await pngToJpeg(out.blob) } : out;
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <EngineNote />
      <MediaPicker media={media} kind="video" disabled={busy} onPicked={reset} />
      {file && ready ? (
        <>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Pause the video on the moment you want (or type a time), then save that frame at full
            resolution.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <TimeField label="Time" valueMs={currentMs} onCommit={seek} disabled={busy} />
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => seek(currentMs - 40)}
            >
              − Frame
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => seek(currentMs + 40)}
            >
              + Frame
            </Button>
          </div>
          <Labelled label="Format">
            <Segmented
              label="Format"
              options={FORMATS}
              value={format}
              onChange={(f) => {
                setFormat(f);
                reset();
              }}
              disabled={busy}
            />
          </Labelled>
          {busy ? (
            <FfmpegBusy status={status} label="Grabbing the frame…" onCancel={job.cancel} />
          ) : (
            <Button block icon="camera-iris" onClick={run} disabled={!sizeAllowed(file.size)}>
              Save frame at {formatTimestamp(currentMs)}
            </Button>
          )}
        </>
      ) : null}
      {status.state === 'done' && file ? (
        <MediaResult
          output={status.result}
          kind="image"
          inputBytes={file.size}
          title="Frame saved"
        />
      ) : null}
      <FfmpegError status={status} />
    </div>
  );
}
