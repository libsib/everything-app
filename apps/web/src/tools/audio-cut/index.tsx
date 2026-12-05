import {
  fullSelection,
  ringtoneSelection,
  type Selection,
} from '@everything/media/audio/cut-selection';
import { copyTarget, type Bitrate, type CutFormat } from '@everything/media/ffmpeg/audio-cut';
import { useState } from 'react';

import { EngineNote, FfmpegBusy, FfmpegError, MediaResult } from '../../components/media/JobViews';
import { Labelled } from '../../components/media/Labelled';
import { MediaPicker } from '../../components/media/MediaPicker';
import { RangePicker } from '../../components/media/RangePicker';
import { useMediaFile } from '../../components/media/useMediaFile';
import { Button, Segmented, Toggle } from '../../components/ui';
import { sizeAllowed } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { FADE_SEC, planCut } from './lib/plan';

const BITRATES = [
  { value: '128', label: '128 kbps' },
  { value: '192', label: '192 kbps' },
] as const satisfies readonly { value: Bitrate; label: string }[];

export default function AudioCutTool() {
  const media = useMediaFile();
  const { file, ready } = media;
  const [selection, setSelection] = useState<Selection | null>(null);
  const [fadeIn, setFadeIn] = useState(false);
  const [fadeOut, setFadeOut] = useState(false);
  const [format, setFormat] = useState<CutFormat>('m4a');
  const [bitrate, setBitrate] = useState<Bitrate>('192');
  const job = useFfmpegJob<MediaOutput>();
  const { busy, status, reset } = job;

  const sel = selection ?? (ready ? fullSelection(ready.durationMs) : null);
  const canCopy = !fadeIn && !fadeOut && file !== null && copyTarget(file.name) !== null;
  const effectiveFormat: CutFormat = format === 'copy' && !canCopy ? 'm4a' : format;
  const formats: { value: CutFormat; label: string; hint?: string }[] = [
    { value: 'm4a', label: 'M4A' },
    { value: 'mp3', label: 'MP3' },
    ...(canCopy ? [{ value: 'copy' as const, label: 'Original', hint: 'No re-encode' }] : []),
  ];

  const run = () => {
    if (!file || !sel) return;
    const plan = planCut(file, {
      startSec: sel.startMs / 1000,
      lengthSec: (sel.endMs - sel.startMs) / 1000,
      fadeInSec: fadeIn ? FADE_SEC : 0,
      fadeOutSec: fadeOut ? FADE_SEC : 0,
      format: effectiveFormat,
      bitrate,
    });
    job.run(plan.run, (bytes) => toOutput(plan, bytes));
  };

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      reset();
    };

  return (
    <div className="flex flex-col gap-5">
      <EngineNote />
      <MediaPicker
        media={media}
        kind="audio"
        disabled={busy}
        onPicked={() => {
          setSelection(null);
          reset();
        }}
      />

      {file && ready && sel ? (
        <>
          <RangePicker
            durationMs={ready.durationMs}
            value={sel}
            onChange={change(setSelection)}
            mediaRef={media.mediaRef}
            currentMs={media.currentMs}
            disabled={busy}
          />
          <div>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => change(setSelection)(ringtoneSelection(ready.durationMs))}
            >
              First 30 s (ringtone)
            </Button>
          </div>
          <Toggle
            label={`Fade in (${FADE_SEC} s)`}
            checked={fadeIn}
            onChange={change(setFadeIn)}
            disabled={busy}
          />
          <Toggle
            label={`Fade out (${FADE_SEC} s)`}
            checked={fadeOut}
            onChange={change(setFadeOut)}
            disabled={busy}
          />
          <Labelled label="Format">
            <Segmented
              label="Format"
              options={formats}
              value={effectiveFormat}
              onChange={change(setFormat)}
              disabled={busy}
            />
          </Labelled>
          {effectiveFormat !== 'copy' ? (
            <Labelled label="Bitrate">
              <Segmented
                label="Bitrate"
                options={BITRATES}
                value={bitrate}
                onChange={change(setBitrate)}
                disabled={busy}
              />
            </Labelled>
          ) : null}
          {busy ? (
            <FfmpegBusy status={status} label="Cutting…" onCancel={job.cancel} />
          ) : (
            <Button block icon="content-cut" onClick={run} disabled={!sizeAllowed(file.size)}>
              Cut audio
            </Button>
          )}
        </>
      ) : null}

      {status.state === 'done' && file ? (
        <MediaResult
          output={status.result}
          kind="audio"
          inputBytes={file.size}
          title="Audio ready"
        />
      ) : null}
      <FfmpegError status={status} />
    </div>
  );
}
