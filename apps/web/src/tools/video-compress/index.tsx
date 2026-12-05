import {
  DEFAULT_PRESET,
  estimateOutputBytes,
  PRESETS,
  type PresetId,
} from '@everything/media/video/compress';
import { useState } from 'react';

import { EngineNote, FfmpegBusy, FfmpegError, MediaResult } from '../../components/media/JobViews';
import { Labelled } from '../../components/media/Labelled';
import { MediaPicker } from '../../components/media/MediaPicker';
import { useMediaFile } from '../../components/media/useMediaFile';
import { Button, formatBytes, Note, Segmented } from '../../components/ui';
import { sizeAllowed } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { planVideoCompress } from './lib/plan';

export default function VideoCompressTool() {
  const media = useMediaFile();
  const { file, ready } = media;
  const [presetId, setPresetId] = useState<PresetId>(DEFAULT_PRESET);
  const job = useFfmpegJob<MediaOutput>();
  const { busy, status, reset } = job;

  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];
  const estimate = file && ready ? estimateOutputBytes(preset, ready.durationMs, file.size) : 0;

  const run = () => {
    if (!file) return;
    const plan = planVideoCompress(file, preset, ready ? ready.durationMs / 1000 : undefined);
    job.run(plan.run, (bytes) => toOutput(plan, bytes));
  };

  const result = status.state === 'done' ? status.result : null;

  return (
    <div className="flex flex-col gap-5">
      <EngineNote />
      <MediaPicker media={media} kind="video" disabled={busy} onPicked={reset} />
      {file ? (
        <>
          <Labelled label="Quality">
            <Segmented
              label="Quality"
              options={PRESETS.map((p) => ({ value: p.id, label: p.label, hint: p.hint }))}
              value={presetId}
              onChange={(id) => {
                setPresetId(id);
                reset();
              }}
              disabled={busy}
            />
          </Labelled>
          {estimate > 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Estimated size: about {formatBytes(estimate)} (from {formatBytes(file.size)})
            </p>
          ) : null}
          {busy ? (
            <FfmpegBusy status={status} label="Compressing video…" onCancel={job.cancel} />
          ) : (
            <Button block icon="video-outline" onClick={run} disabled={!sizeAllowed(file.size)}>
              Compress
            </Button>
          )}
        </>
      ) : null}
      {result && file ? (
        <MediaResult output={result} kind="video" inputBytes={file.size} title="Video compressed">
          {result.blob.size >= file.size ? (
            <Note>This video is already compact: the result isn’t smaller. Keep the original.</Note>
          ) : null}
        </MediaResult>
      ) : null}
      <FfmpegError status={status} />
    </div>
  );
}
