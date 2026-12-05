import { MAX_CLIPS, MIN_CLIPS, RESOLUTIONS, type Resolution } from '@everything/media/video/merge';
import { useState } from 'react';

import {
  EngineNote,
  FfmpegBusy,
  FfmpegError,
  MediaResult,
  SizeNote,
} from '../../components/media/JobViews';
import { Labelled } from '../../components/media/Labelled';
import { Button, FileDrop, Note, Segmented, Toggle } from '../../components/ui';
import { VIDEO_ACCEPT, sizeAllowed } from '../../lib/ffmpeg/paths';
import { toOutput, type MediaOutput } from '../../lib/ffmpeg/types';
import { useFfmpegJob } from '../../lib/ffmpeg/useFfmpegJob';
import { planVideoMerge } from './lib/plan';

export default function VideoMergeTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [resolution, setResolution] = useState<Resolution>('720');
  const [keepAudio, setKeepAudio] = useState(true);
  const job = useFfmpegJob<MediaOutput>();
  const { busy, status, reset } = job;

  const total = files.reduce((s, f) => s + f.size, 0);
  const canRun = files.length >= MIN_CLIPS && files.length <= MAX_CLIPS && sizeAllowed(total);

  const run = () => {
    const plan = planVideoMerge(files, resolution, keepAudio);
    job.run(plan.run, (bytes) => toOutput(plan, bytes));
  };

  return (
    <div className="flex flex-col gap-5">
      <EngineNote />
      <FileDrop
        files={files}
        onChange={(f) => {
          setFiles(f);
          reset();
        }}
        accept={VIDEO_ACCEPT}
        multiple
        reorderable
        disabled={busy}
        label="Drop videos to join"
        hint={`${MIN_CLIPS}–${MAX_CLIPS} clips, joined in this order`}
      />
      {files.length > MAX_CLIPS ? (
        <Note tone="warning">Merge up to {MAX_CLIPS} clips at a time.</Note>
      ) : null}
      {files.length > 0 ? <SizeNote bytes={total} /> : null}
      {files.length > 0 ? (
        <>
          <Labelled label="Resolution">
            <Segmented
              label="Resolution"
              options={RESOLUTIONS}
              value={resolution}
              onChange={(r) => {
                setResolution(r);
                reset();
              }}
              disabled={busy}
            />
          </Labelled>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            The first clip sets the shape; others are fitted with black bars, never stretched.
            Everything is re-encoded, which is slow in the browser.
          </p>
          <Toggle
            label="Keep audio"
            hint="Clips without sound get silence"
            checked={keepAudio}
            onChange={(v) => {
              setKeepAudio(v);
              reset();
            }}
            disabled={busy}
          />
          {busy ? (
            <FfmpegBusy status={status} label="Joining clips…" onCancel={job.cancel} />
          ) : (
            <Button block icon="movie-open-plus-outline" onClick={run} disabled={!canRun}>
              Merge {files.length} clips
            </Button>
          )}
        </>
      ) : null}
      {status.state === 'done' ? (
        <MediaResult
          output={status.result}
          kind="video"
          inputBytes={total}
          title="Merged video ready"
        />
      ) : null}
      <FfmpegError status={status} />
    </div>
  );
}
