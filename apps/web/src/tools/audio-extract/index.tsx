import {
  AUDIO_EXTRACT_OPTIONS,
  type AudioExtractFormat,
  type AudioExtractMethod,
} from '@everything/media/ffmpeg/audio-extract';
import { useState } from 'react';

import { EngineNote, FfmpegBusy, FfmpegError, MediaResult } from '../../components/media/JobViews';
import { Labelled } from '../../components/media/Labelled';
import { MediaPicker } from '../../components/media/MediaPicker';
import { useMediaFile } from '../../components/media/useMediaFile';
import { Button, Segmented } from '../../components/ui';
import { sizeAllowed } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { planAudioExtract } from './lib/plan';

type Extracted = MediaOutput & { method: AudioExtractMethod | null };

const METHOD_LABEL: Record<AudioExtractMethod, string> = {
  copy: 'Lossless copy of the original audio',
  transcode: 'Converted',
};

export default function AudioExtractTool() {
  const media = useMediaFile();
  const { file, ready } = media;
  const [format, setFormat] = useState<AudioExtractFormat>('m4a');
  const job = useFfmpegJob<Extracted>();
  const { busy, status } = job;

  const run = () => {
    if (!file) return;
    const plan = planAudioExtract(file, format, ready ? ready.durationMs / 1000 : undefined);
    job.run(plan.run, (bytes) => ({ ...toOutput(plan, bytes), method: plan.method() }));
  };

  return (
    <div className="flex flex-col gap-5">
      <EngineNote />
      <MediaPicker media={media} kind="video" disabled={busy} onPicked={job.reset} />
      {file ? (
        <>
          <Labelled label="Output format">
            <Segmented
              label="Output format"
              options={AUDIO_EXTRACT_OPTIONS}
              value={format}
              onChange={(f) => {
                setFormat(f);
                job.reset();
              }}
              disabled={busy}
            />
          </Labelled>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {format === 'm4a'
              ? 'AAC audio (most phone and camera videos) is copied as is, without quality loss. Other audio is converted to AAC.'
              : 'Uncompressed 16-bit WAV: large files, best for editing.'}
          </p>
          {busy ? (
            <FfmpegBusy status={status} label="Extracting audio…" onCancel={job.cancel} />
          ) : (
            <Button
              block
              icon="music-note-outline"
              onClick={run}
              disabled={!sizeAllowed(file.size)}
            >
              Extract {format.toUpperCase()}
            </Button>
          )}
        </>
      ) : null}
      {status.state === 'done' && file ? (
        <MediaResult
          output={status.result}
          kind="audio"
          inputBytes={file.size}
          title="Audio extracted"
        >
          {status.result.method ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {METHOD_LABEL[status.result.method]}
            </p>
          ) : null}
        </MediaResult>
      ) : null}
      <FfmpegError status={status} />
    </div>
  );
}
