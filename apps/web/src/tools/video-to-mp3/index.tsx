import { MP3_BITRATE_OPTIONS, type Mp3Bitrate } from '@everything/media/ffmpeg/video-to-mp3';
import { useState } from 'react';

import { EngineNote, FfmpegBusy, FfmpegError, MediaResult } from '../../components/media/JobViews';
import { Labelled } from '../../components/media/Labelled';
import { MediaPicker } from '../../components/media/MediaPicker';
import { useMediaFile } from '../../components/media/useMediaFile';
import { Button, Segmented } from '../../components/ui';
import { sizeAllowed } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { planMp3 } from './lib/plan';

export default function VideoToMp3Tool() {
  const media = useMediaFile();
  const { file, ready } = media;
  const [bitrate, setBitrate] = useState<Mp3Bitrate>('192');
  const job = useFfmpegJob<MediaOutput>();
  const { busy, status } = job;

  const run = () => {
    if (!file) return;
    const plan = planMp3(file, bitrate, ready ? ready.durationMs / 1000 : undefined);
    job.run(plan.run, (bytes) => toOutput(plan, bytes));
  };

  return (
    <div className="flex flex-col gap-5">
      <EngineNote />
      <MediaPicker media={media} kind="video" disabled={busy} onPicked={job.reset} />
      {file ? (
        <>
          <Labelled label="Quality">
            <Segmented
              label="Quality"
              options={MP3_BITRATE_OPTIONS}
              value={bitrate}
              onChange={(b) => {
                setBitrate(b);
                job.reset();
              }}
              disabled={busy}
            />
          </Labelled>
          {busy ? (
            <FfmpegBusy status={status} label="Extracting MP3…" onCancel={job.cancel} />
          ) : (
            <Button
              block
              icon="file-music-outline"
              onClick={run}
              disabled={!sizeAllowed(file.size)}
            >
              Convert to MP3
            </Button>
          )}
        </>
      ) : null}
      {status.state === 'done' && file ? (
        <MediaResult output={status.result} kind="audio" inputBytes={file.size} title="MP3 ready" />
      ) : null}
      <FfmpegError status={status} />
    </div>
  );
}
