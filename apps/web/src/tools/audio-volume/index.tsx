import {
  clampGainDb,
  detectMediaKind,
  FADE_OPTIONS,
  formatGain,
  GAIN_PRESETS,
  GAIN_STEP_DB,
  isNoop,
  LOUDNESS_TARGETS,
  loudnessTarget,
  MAX_GAIN_DB,
  MIN_GAIN_DB,
  VOLUME_MODE_OPTIONS,
  type LoudnessTargetId,
  type VolumeMode,
} from '@everything/media/ffmpeg/volume';
import { useRef, useState } from 'react';

import {
  EngineNote,
  FfmpegBusy,
  FfmpegError,
  MediaResult,
  SizeNote,
} from '../../components/media/JobViews';
import { Labelled } from '../../components/media/Labelled';
import { BlobMedia, MediaPlayer, type MediaInfo } from '../../components/media/MediaPlayer';
import { Button, Chips, FileDrop, Note, Segmented } from '../../components/ui';
import { AUDIO_ACCEPT, sizeAllowed, VIDEO_ACCEPT } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { planVolume, type VolumeRunInfo } from './lib/plan';

const ACCEPT = `${AUDIO_ACCEPT},${VIDEO_ACCEPT}`;

const FADES = FADE_OPTIONS.map((s) => ({ value: String(s), label: s === 0 ? 'Off' : `${s} s` }));

const GAIN_CHIPS = GAIN_PRESETS.map((db) => ({ value: String(db), label: formatGain(db) }));

type Result = MediaOutput & { info: VolumeRunInfo };

const lufs = (n: number) => `${n.toFixed(1).replace('-', '−')} LUFS`;

export default function AudioVolumeTool() {
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [mode, setMode] = useState<VolumeMode>('gain');
  const [gainDb, setGainDb] = useState(6);
  const [target, setTarget] = useState<LoudnessTargetId>('voice');
  const [fadeIn, setFadeIn] = useState('0');
  const [fadeOut, setFadeOut] = useState('0');
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement>(null);
  const job = useFfmpegJob<Result>();
  const { busy, status, reset } = job;

  const kind = file ? (detectMediaKind(file.name, file.type) ?? 'audio') : null;
  const options = {
    mode,
    gainDb,
    target,
    fadeInSec: Number(fadeIn),
    fadeOutSec: Number(fadeOut),
  };
  const noop = isNoop(options);

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      reset();
    };

  const pick = (files: File[]) => {
    setFile(files[0] ?? null);
    setInfo(null);
    reset();
  };

  const run = () => {
    if (!file || !kind) return;
    const durationMs = info?.playable ? info.durationMs : undefined;
    const plan = planVolume(file, kind, options, durationMs);
    job.run(plan.run, (bytes) => ({ ...toOutput(plan, bytes), info: { ...plan.info } }));
  };

  const result = status.state === 'done' ? status.result : null;

  return (
    <div className="flex flex-col gap-5">
      <EngineNote />
      <FileDrop
        files={file ? [file] : []}
        onChange={pick}
        accept={ACCEPT}
        disabled={busy}
        label="Drop an audio file or a video"
        hint="MP3, M4A, WAV, FLAC, OGG… or MP4, MOV, MKV, WebM (the picture is kept as is)"
      />
      {file ? <SizeNote bytes={file.size} /> : null}
      {file && kind ? (
        <MediaPlayer kind={kind} blob={file} mediaRef={mediaRef} onInfo={setInfo} />
      ) : null}

      {file && kind ? (
        <>
          <Labelled label="Mode">
            <Segmented
              label="Mode"
              options={VOLUME_MODE_OPTIONS}
              value={mode}
              onChange={change(setMode)}
              disabled={busy}
            />
          </Labelled>

          {mode === 'gain' ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Volume change
                </span>
                <span className="font-semibold tabular-nums">{formatGain(gainDb)}</span>
              </div>
              <input
                type="range"
                aria-label="Volume change in dB"
                aria-valuetext={formatGain(gainDb)}
                min={MIN_GAIN_DB}
                max={MAX_GAIN_DB}
                step={GAIN_STEP_DB}
                value={gainDb}
                disabled={busy}
                onChange={(e) => change(setGainDb)(clampGainDb(Number(e.target.value)))}
                className="w-full accent-accent"
              />
              <Chips
                label="Quick volume"
                options={GAIN_CHIPS}
                value={String(gainDb)}
                onChange={(v) => change(setGainDb)(Number(v))}
                disabled={busy}
              />
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {gainDb > 0
                  ? 'Boosts go through a limiter that holds peaks just under the maximum, so loud parts don’t crackle.'
                  : '+6 dB sounds about twice as loud; −6 dB about half.'}
              </p>
            </div>
          ) : (
            <Labelled label="Target loudness">
              <Segmented
                label="Target loudness"
                options={LOUDNESS_TARGETS}
                value={target}
                onChange={change(setTarget)}
                disabled={busy}
              />
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                EBU R128 loudness normalization in two passes: FFmpeg measures the whole file first,
                then applies one even gain to reach {loudnessTarget(target).hint}.
              </p>
            </Labelled>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Labelled label="Fade in">
              <Segmented
                label="Fade in"
                options={FADES}
                value={fadeIn}
                onChange={change(setFadeIn)}
                disabled={busy}
              />
            </Labelled>
            <Labelled label="Fade out">
              <Segmented
                label="Fade out"
                options={FADES}
                value={fadeOut}
                onChange={change(setFadeOut)}
                disabled={busy}
              />
            </Labelled>
          </div>

          {noop ? <Note>Pick a volume change, Normalize or a fade.</Note> : null}
          {busy ? (
            <FfmpegBusy
              status={status}
              label={kind === 'video' ? 'Changing the video’s sound…' : 'Changing the volume…'}
              onCancel={job.cancel}
            />
          ) : (
            <Button
              block
              icon="volume-high"
              onClick={run}
              disabled={noop || !sizeAllowed(file.size)}
            >
              {mode === 'normalize' ? 'Normalize' : 'Apply'}
            </Button>
          )}
        </>
      ) : null}

      {result && file && kind ? (
        <MediaResult
          output={result}
          kind={kind}
          inputBytes={file.size}
          title={kind === 'video' ? 'Video ready' : 'Audio ready'}
        >
          {mode === 'normalize' ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {result.info.measured
                ? `Measured ${lufs(result.info.measured.inputI)} → normalized to ${lufs(loudnessTarget(target).i)} (two-pass).`
                : `Normalized to ${lufs(loudnessTarget(target).i)} (single pass: the measurement couldn’t be read).`}
            </p>
          ) : null}
          {result.info.fadeOutSkipped ? (
            <Note tone="warning" icon="alert-outline">
              The fade out was skipped: the file’s length couldn’t be read or is shorter than the
              fade.
            </Note>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Before (original)
            </span>
            <BlobMedia blob={file} kind={kind} />
          </div>
        </MediaResult>
      ) : null}
      <FfmpegError status={status} />
    </div>
  );
}
