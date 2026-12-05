import { fullSelection, type Selection } from '@everything/media/audio/cut-selection';
import type { TrimMode } from '@everything/media/ffmpeg/trim';
import { useState } from 'react';

import { EngineNote, FfmpegBusy, FfmpegError, MediaResult } from '../../components/media/JobViews';
import { MediaPicker } from '../../components/media/MediaPicker';
import { RangePicker } from '../../components/media/RangePicker';
import { useMediaFile } from '../../components/media/useMediaFile';
import { Button, Segmented, Toggle } from '../../components/ui';
import { sizeAllowed } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { planTrim } from './lib/plan';

const MODES = [
  { value: 'copy', label: 'Fast', hint: 'No re-encode, cuts at keyframes' },
  { value: 'exact', label: 'Exact', hint: 'Frame-accurate, slower' },
] as const satisfies readonly { value: TrimMode; label: string; hint: string }[];

export default function VideoTrimTool() {
  const media = useMediaFile();
  const { file, ready } = media;
  const [selection, setSelection] = useState<Selection | null>(null);
  const [mode, setMode] = useState<TrimMode>('copy');
  const [includeAudio, setIncludeAudio] = useState(true);
  const job = useFfmpegJob<MediaOutput>();
  const { busy, status } = job;

  const sel = selection ?? (ready ? fullSelection(ready.durationMs) : null);

  const run = () => {
    if (!file || !sel) return;
    const plan = planTrim(file, {
      startSec: sel.startMs / 1000,
      endSec: sel.endMs / 1000,
      includeAudio,
      mode,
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
          setSelection(null);
          job.reset();
        }}
      />

      {file && ready && sel ? (
        <>
          <RangePicker
            durationMs={ready.durationMs}
            value={sel}
            onChange={(s) => {
              setSelection(s);
              job.reset();
            }}
            mediaRef={media.mediaRef}
            currentMs={media.currentMs}
            disabled={busy}
          />
          <Segmented
            label="Cut mode"
            options={MODES}
            value={mode}
            onChange={(m) => {
              setMode(m);
              job.reset();
            }}
            disabled={busy}
          />
          <Toggle
            label="Keep audio"
            checked={includeAudio}
            onChange={(v) => {
              setIncludeAudio(v);
              job.reset();
            }}
            disabled={busy}
          />
          {busy ? (
            <FfmpegBusy status={status} label="Cutting the clip…" onCancel={job.cancel} />
          ) : (
            <Button block icon="content-cut" onClick={run} disabled={!sizeAllowed(file.size)}>
              Cut clip
            </Button>
          )}
        </>
      ) : null}

      {status.state === 'done' && file ? (
        <MediaResult
          output={status.result}
          kind="video"
          inputBytes={file.size}
          title="Clip ready"
        />
      ) : null}
      <FfmpegError status={status} />
    </div>
  );
}
