import {
  availableFormats,
  BITRATES,
  CROSSFADES,
  FORMATS,
  MAX_MERGE,
  MIN_MERGE,
  type AudioFormat,
  type Bitrate,
  type CrossfadeSec,
} from '@everything/media/ffmpeg/audio-convert';
import { useState } from 'react';

import {
  EngineNote,
  FfmpegBusy,
  FfmpegError,
  MediaResult,
  SizeNote,
} from '../../components/media/JobViews';
import { Labelled } from '../../components/media/Labelled';
import { MediaPicker } from '../../components/media/MediaPicker';
import { useMediaFile } from '../../components/media/useMediaFile';
import { Button, FileDrop, Note, Segmented, Toggle } from '../../components/ui';
import { AUDIO_ACCEPT, VIDEO_ACCEPT, sizeAllowed } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { planConvert, planMerge, WEB_OGG_CODEC } from './lib/plan';

type Mode = 'convert' | 'merge';

const MODES = [
  { value: 'convert', label: 'Convert' },
  { value: 'merge', label: 'Merge' },
] as const satisfies readonly { value: Mode; label: string }[];

const FORMAT_OPTIONS = availableFormats(WEB_OGG_CODEC).map((f) => ({
  value: f,
  label: FORMATS[f].label,
}));
const BITRATE_OPTIONS = BITRATES.map((b) => ({ value: b.value, label: `${b.label}k` }));
const FADE_OPTIONS = CROSSFADES.map((s) => ({
  value: String(s) as `${CrossfadeSec}`,
  label: s === 0 ? 'Off' : `${s} s`,
}));

export default function AudioConvertTool() {
  const [mode, setMode] = useState<Mode>('convert');
  const media = useMediaFile();
  const [files, setFiles] = useState<File[]>([]);
  const [format, setFormat] = useState<AudioFormat>('mp3');
  const [bitrate, setBitrate] = useState<Bitrate>('192');
  const [mono, setMono] = useState(false);
  const [fade, setFade] = useState<`${CrossfadeSec}`>('0');
  const job = useFfmpegJob<MediaOutput>();
  const { busy, status, reset } = job;

  const options = { format, bitrate, mono, oggCodec: WEB_OGG_CODEC };
  const mergeBytes = files.reduce((s, f) => s + f.size, 0);
  const inputBytes = mode === 'convert' ? (media.file?.size ?? 0) : mergeBytes;
  const canRun =
    mode === 'convert'
      ? media.file !== null && sizeAllowed(inputBytes)
      : files.length >= MIN_MERGE && files.length <= MAX_MERGE && sizeAllowed(inputBytes);

  const run = () => {
    const plan =
      mode === 'convert'
        ? media.file &&
          planConvert(media.file, options, media.ready ? media.ready.durationMs / 1000 : undefined)
        : planMerge(files, options, Number(fade));
    if (plan) job.run(plan.run, (bytes) => toOutput(plan, bytes));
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
      <Segmented
        label="Mode"
        options={MODES}
        value={mode}
        onChange={change(setMode)}
        disabled={busy}
      />

      {mode === 'convert' ? (
        <MediaPicker media={media} kind="audio" disabled={busy} onPicked={reset} />
      ) : (
        <>
          <FileDrop
            files={files}
            onChange={change(setFiles)}
            accept={`${AUDIO_ACCEPT},${VIDEO_ACCEPT}`}
            multiple
            reorderable
            disabled={busy}
            label="Drop audio files to join"
            hint={`${MIN_MERGE}–${MAX_MERGE} files, joined in this order`}
          />
          {files.length > MAX_MERGE ? (
            <Note tone="warning">Merge up to {MAX_MERGE} files at a time.</Note>
          ) : null}
          {files.length > 0 ? <SizeNote bytes={mergeBytes} /> : null}
        </>
      )}

      <Labelled label="Format">
        <Segmented
          label="Format"
          options={FORMAT_OPTIONS}
          value={format}
          onChange={change(setFormat)}
          disabled={busy}
        />
      </Labelled>
      {FORMATS[format].lossy ? (
        <Labelled label="Bitrate (kbps)">
          <Segmented
            label="Bitrate"
            options={BITRATE_OPTIONS}
            value={bitrate}
            onChange={change(setBitrate)}
            disabled={busy}
          />
        </Labelled>
      ) : null}
      {mode === 'merge' ? (
        <Labelled label="Crossfade">
          <Segmented
            label="Crossfade"
            options={FADE_OPTIONS}
            value={fade}
            onChange={change(setFade)}
            disabled={busy}
          />
        </Labelled>
      ) : null}
      <Toggle
        label="Mono"
        hint="Half the size; fine for voice"
        checked={mono}
        onChange={change(setMono)}
        disabled={busy}
      />

      {busy ? (
        <FfmpegBusy
          status={status}
          label={mode === 'convert' ? 'Converting…' : 'Joining files…'}
          onCancel={job.cancel}
        />
      ) : (
        <Button block icon="swap-horizontal" onClick={run} disabled={!canRun}>
          {mode === 'convert'
            ? `Convert to ${FORMATS[format].label}`
            : `Merge ${files.length} files`}
        </Button>
      )}

      {status.state === 'done' ? (
        <MediaResult
          output={status.result}
          kind="audio"
          inputBytes={inputBytes}
          title="Audio ready"
        />
      ) : null}
      <FfmpegError status={status} />
    </div>
  );
}
