import { AUDIO_PRESETS, type AudioPresetId } from '@everything/media/audio/compress';
import { useState } from 'react';

import { EngineNote, FfmpegBusy, FfmpegError, MediaResult } from '../../components/media/JobViews';
import { Labelled } from '../../components/media/Labelled';
import { MediaPicker } from '../../components/media/MediaPicker';
import { useMediaFile } from '../../components/media/useMediaFile';
import { Button, Note, Segmented } from '../../components/ui';
import { sizeAllowed } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { planAudioCompress } from './lib/plan';

export default function AudioCompressTool() {
  const media = useMediaFile();
  const { file, ready } = media;
  const [presetId, setPresetId] = useState<AudioPresetId>('medium');
  const job = useFfmpegJob<MediaOutput>();
  const { busy, status, reset } = job;

  const preset = AUDIO_PRESETS.find((p) => p.id === presetId) ?? AUDIO_PRESETS[0];

  const run = () => {
    if (!file) return;
    const plan = planAudioCompress(file, preset, ready ? ready.durationMs / 1000 : undefined);
    job.run(plan.run, (bytes) => toOutput(plan, bytes));
  };

  const result = status.state === 'done' ? status.result : null;

  return (
    <div className="flex flex-col gap-5">
      <EngineNote />
      <MediaPicker media={media} kind="audio" disabled={busy} onPicked={reset} />
      {file ? (
        <>
          <Labelled label="Quality">
            <Segmented
              label="Quality"
              options={AUDIO_PRESETS.map((p) => ({ value: p.id, label: p.label, hint: p.hint }))}
              value={presetId}
              onChange={(id) => {
                setPresetId(id);
                reset();
              }}
              disabled={busy}
            />
          </Labelled>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Saves as AAC in an .m4a file.</p>
          {busy ? (
            <FfmpegBusy status={status} label="Compressing audio…" onCancel={job.cancel} />
          ) : (
            <Button block icon="tune" onClick={run} disabled={!sizeAllowed(file.size)}>
              Compress
            </Button>
          )}
        </>
      ) : null}
      {result && file ? (
        <MediaResult output={result} kind="audio" inputBytes={file.size} title="Audio compressed">
          {result.blob.size >= file.size ? (
            <Note>
              This file is already smaller than the chosen quality. Keep the original, or pick a
              lower quality.
            </Note>
          ) : null}
        </MediaResult>
      ) : null}
      <FfmpegError status={status} />
    </div>
  );
}
