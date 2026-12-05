import { SPEED_PRESETS, type SpeedValue } from '@everything/media/ffmpeg/video-speed';
import { useState } from 'react';

import { EngineNote, FfmpegBusy, FfmpegError, MediaResult } from '../../components/media/JobViews';
import { Labelled } from '../../components/media/Labelled';
import { MediaPicker } from '../../components/media/MediaPicker';
import { useMediaFile } from '../../components/media/useMediaFile';
import { Button, Note, Segmented, Toggle } from '../../components/ui';
import { sizeAllowed } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { planSpeed } from './lib/plan';

const OPTIONS = SPEED_PRESETS.map((p) => ({
  value: String(p.value),
  label: p.label,
  hint: p.hint,
}));

export default function VideoSpeedTool() {
  const media = useMediaFile();
  const { file, ready } = media;
  const [speed, setSpeed] = useState<SpeedValue>(2);
  const [mute, setMute] = useState(false);
  const [reverse, setReverse] = useState(false);
  const job = useFfmpegJob<MediaOutput>();
  const { busy, status, reset } = job;

  const noop = speed === 1 && !mute && !reverse;

  const run = () => {
    if (!file) return;
    const plan = planSpeed(file, { speed, mute, reverse }, ready?.durationMs);
    job.run(plan.run, (bytes) => toOutput(plan, bytes));
  };

  return (
    <div className="flex flex-col gap-5">
      <EngineNote />
      <MediaPicker media={media} kind="video" disabled={busy} onPicked={reset} />
      {file ? (
        <>
          <Labelled label="Speed">
            <Segmented
              label="Speed"
              options={OPTIONS}
              value={String(speed)}
              onChange={(v) => {
                setSpeed(Number(v) as SpeedValue);
                reset();
              }}
              disabled={busy}
            />
          </Labelled>
          <Toggle
            label="Mute"
            hint="Remove the sound"
            checked={mute}
            onChange={(v) => {
              setMute(v);
              reset();
            }}
            disabled={busy}
          />
          <Toggle
            label="Reverse"
            hint="Play backwards (keeps the whole clip in memory: short clips only)"
            checked={reverse}
            onChange={(v) => {
              setReverse(v);
              reset();
            }}
            disabled={busy}
          />
          {noop ? <Note>Pick a speed, Mute or Reverse to change the video.</Note> : null}
          {busy ? (
            <FfmpegBusy status={status} label="Processing video…" onCancel={job.cancel} />
          ) : (
            <Button
              block
              icon="speedometer"
              onClick={run}
              disabled={noop || !sizeAllowed(file.size)}
            >
              Apply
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
