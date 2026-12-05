import { RECORDING_QUALITIES, type RecordingQualityId } from '@everything/media/audio/recording';
import { formatTimestamp } from '@everything/shared';
import { useState } from 'react';

import { Labelled } from '../../components/media/Labelled';
import { Icon } from '../../components/Icon';
import { Button, Card, ErrorNote, Note, Segmented } from '../../components/ui';
import { RecordingRow } from './RecordingRow';
import { browserSupport, useRecorder, type RecorderPhase } from './useRecorder';
import { usePlayback } from './usePlayback';
import { useRecordings } from './useRecordings';

const PHASE_LABEL: Record<RecorderPhase, string> = {
  idle: 'Press Record to start',
  starting: 'Waiting for the microphone…',
  recording: 'Recording…',
  paused: 'Paused',
  saving: 'Saving…',
};

const QUALITY_OPTIONS = RECORDING_QUALITIES.map((q) => ({
  value: q.id,
  label: q.label,
  hint: q.hint,
}));

/** Bars of the level meter, relative heights so it reads as a little waveform (like the app). */
const BARS = [0.35, 0.55, 0.75, 0.9, 1, 0.9, 0.75, 0.55, 0.35];

function LevelMeter({ level, active }: { level: number; active: boolean }) {
  return (
    <div className="flex h-14 items-center justify-center gap-1.5" aria-hidden="true">
      {BARS.map((weight, i) => (
        <span
          key={i}
          className={`h-14 w-2 rounded-full transition-transform duration-100 ${
            active ? 'bg-red-500' : 'bg-zinc-300 dark:bg-zinc-700'
          }`}
          style={{ transform: `scaleY(${0.08 + (weight - 0.08) * level})` }}
        />
      ))}
    </div>
  );
}

export default function VoiceRecorderTool() {
  const [quality, setQuality] = useState<RecordingQualityId>('voice');
  const [unsupported] = useState(browserSupport);
  const recordings = useRecordings();
  const playback = usePlayback();
  const recorder = useRecorder(recordings.add);
  const [confirmClear, setConfirmClear] = useState(false);
  const { phase } = recorder;
  const busy = phase !== 'idle';
  const problem = recorder.problem ?? unsupported;

  const start = () => {
    playback.stop();
    void recorder.start(quality);
  };

  return (
    <div className="flex flex-col gap-5">
      <Card className="items-center text-center">
        <p
          className={`text-5xl font-light tabular-nums ${phase === 'recording' ? 'text-red-600 dark:text-red-400' : ''}`}
          aria-live="off"
        >
          {formatTimestamp(recorder.elapsedMs)}
        </p>
        <p className="text-sm text-zinc-500 dark:text-zinc-400" role="status">
          {PHASE_LABEL[phase]}
        </p>
        <LevelMeter level={recorder.level} active={phase === 'recording' || phase === 'paused'} />
        <div className="flex flex-wrap justify-center gap-3">
          {phase === 'idle' || phase === 'starting' ? (
            <Button
              variant="danger"
              icon="microphone"
              onClick={start}
              disabled={phase === 'starting' || unsupported !== null}
            >
              Record
            </Button>
          ) : (
            <>
              {phase === 'paused' ? (
                <Button variant="secondary" icon="microphone" onClick={recorder.resume}>
                  Resume
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  icon="pause"
                  onClick={recorder.pause}
                  disabled={phase === 'saving'}
                >
                  Pause
                </Button>
              )}
              <Button
                variant="danger"
                icon="stop"
                onClick={recorder.stop}
                disabled={phase === 'saving'}
              >
                Stop and save
              </Button>
            </>
          )}
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Keep this tab open while recording. The microphone is released as soon as you stop.
        </p>
      </Card>

      {problem ? (
        problem.kind === 'denied' ? (
          <Note tone="warning" icon="microphone-off">
            {problem.message}
          </Note>
        ) : (
          <ErrorNote>{problem.message}</ErrorNote>
        )
      ) : null}

      <Labelled label="Quality">
        <Segmented
          label="Quality"
          options={QUALITY_OPTIONS}
          value={quality}
          onChange={setQuality}
          disabled={busy}
        />
      </Labelled>

      <section className="flex flex-col gap-3" aria-labelledby="recordings-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="recordings-heading" className="font-semibold">
            Recordings
          </h3>
          {recordings.list.length > 0 ? (
            confirmClear ? (
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setConfirmClear(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  icon="delete-sweep-outline"
                  onClick={() => {
                    playback.stop();
                    recordings.clear();
                    setConfirmClear(false);
                  }}
                >
                  Delete {recordings.list.length === 1 ? 'it' : `all ${recordings.list.length}`}
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                icon="delete-sweep-outline"
                disabled={busy}
                onClick={() => setConfirmClear(true)}
              >
                Delete all
              </Button>
            )
          ) : null}
        </div>

        <p className="flex items-start gap-2 text-sm text-zinc-500 dark:text-zinc-400">
          <Icon name="shield-lock-outline" size={18} className="mt-0.5 shrink-0" />
          {recordings.persistence === 'memory'
            ? 'This browser won’t let the page store files, so recordings disappear when you close or reload the tab. Download the ones you want to keep.'
            : 'Recordings are saved in this browser on this device (never uploaded) until you delete them. Clearing your browser’s site data also removes them.'}
        </p>
        {recordings.storageError ? <ErrorNote>{recordings.storageError}</ErrorNote> : null}
        {playback.error ? <ErrorNote>{playback.error}</ErrorNote> : null}

        {recordings.list.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {recordings.persistence === 'loading' ? 'Loading…' : 'No recordings yet.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {recordings.list.map((item) => {
              const active = playback.currentId === item.id;
              return (
                <RecordingRow
                  key={item.id}
                  item={item}
                  active={active}
                  playing={active && playback.playing}
                  positionMs={active ? playback.positionMs : 0}
                  disabled={busy}
                  onTogglePlay={() => playback.toggle(item.id, item.blob)}
                  onRename={(name) => recordings.rename(item.id, name)}
                  onDelete={() => {
                    if (active) playback.stop();
                    recordings.remove(item.id);
                  }}
                />
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
