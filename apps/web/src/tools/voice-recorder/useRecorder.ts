import {
  extensionForMime,
  meteringToLevel,
  pickRecordingFormat,
  recordingQuality,
  samplesToDbfs,
  type RecordingQualityId,
} from '@everything/media/audio/recording';
import { useCallback, useEffect, useRef, useState } from 'react';

import { elapsedMs, pauseClock, resumeClock, startClock, type Clock } from './lib/clock';
import { micProblem, recorderSupport, type MicProblem } from './lib/mic';

export type RecorderPhase = 'idle' | 'starting' | 'recording' | 'paused' | 'saving';

export type Finished = { blob: Blob; ext: string; durationMs: number; startedAt: Date };

type Session = {
  stream: MediaStream;
  recorder: MediaRecorder;
  chunks: Blob[];
  audio: AudioContext | null;
  analyser: AnalyserNode | null;
  clock: Clock;
  startedAt: Date;
  ext: string;
  frame: number;
};

/** Stops the mic (the browser's recording indicator goes away) and the level meter. */
function release(s: Session) {
  cancelAnimationFrame(s.frame);
  for (const track of s.stream.getTracks()) track.stop();
  void s.audio?.close().catch(() => {});
}

export function browserSupport(): MicProblem | null {
  return recorderSupport({
    secureContext: globalThis.isSecureContext !== false,
    getUserMedia: typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
    mediaRecorder: typeof MediaRecorder !== 'undefined',
  });
}

/**
 * MediaRecorder as React state: start (asks for the mic), pause/resume, stop (resolves the
 * finished recording through `onFinished`), a live level from an AnalyserNode and the
 * elapsed time. Leaving the page stops the mic and drops an unfinished recording.
 */
export function useRecorder(onFinished: (r: Finished) => void) {
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [problem, setProblem] = useState<MicProblem | null>(null);
  const session = useRef<Session | null>(null);
  const finished = useRef(onFinished);
  useEffect(() => {
    finished.current = onFinished;
  }, [onFinished]);

  useEffect(
    () => () => {
      const s = session.current;
      session.current = null;
      if (!s) return;
      s.recorder.ondataavailable = null;
      s.recorder.onstop = null;
      if (s.recorder.state !== 'inactive') s.recorder.stop();
      release(s);
    },
    [],
  );

  // Ask before closing the tab mid-recording.
  const active = phase === 'recording' || phase === 'paused';
  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [active]);

  /** Updates the time and meter every animation frame until the session is released. */
  const watch = useCallback((s: Session) => {
    const buf = s.analyser ? new Float32Array(s.analyser.fftSize) : null;
    const frame = () => {
      if (session.current !== s) return;
      // Rounded so React only re-renders when the display changes (tenths, 1/40 of the meter).
      setElapsed(Math.floor(elapsedMs(s.clock, performance.now()) / 100) * 100);
      if (s.analyser && buf && s.recorder.state === 'recording') {
        s.analyser.getFloatTimeDomainData(buf);
        setLevel(Math.round(meteringToLevel(samplesToDbfs(buf)) * 40) / 40);
      } else {
        setLevel(0);
      }
      s.frame = requestAnimationFrame(frame);
    };
    s.frame = requestAnimationFrame(frame);
  }, []);

  const start = useCallback(
    async (quality: RecordingQualityId) => {
      if (session.current) return;
      const unsupported = browserSupport();
      if (unsupported) {
        setProblem(unsupported);
        return;
      }
      setProblem(null);
      setPhase('starting');
      const q = recordingQuality(quality);
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: { ideal: q.channels }, echoCancellation: q.channels === 1 },
        });
      } catch (e) {
        setProblem(micProblem(e));
        setPhase('idle');
        return;
      }

      try {
        const format = pickRecordingFormat((m) => MediaRecorder.isTypeSupported(m));
        const recorder = new MediaRecorder(stream, {
          ...(format.mimeType ? { mimeType: format.mimeType } : {}),
          audioBitsPerSecond: q.bitRate,
        });
        let audio: AudioContext | null = null;
        let analyser: AnalyserNode | null = null;
        try {
          audio = new AudioContext();
          analyser = audio.createAnalyser();
          analyser.fftSize = 1024;
          audio.createMediaStreamSource(stream).connect(analyser);
          // Safari may create it suspended once the click's user gesture has passed.
          void audio.resume().catch(() => {});
        } catch {
          // No meter is fine; recording still works.
        }
        const s: Session = {
          stream,
          recorder,
          chunks: [],
          audio,
          analyser,
          clock: startClock(performance.now()),
          startedAt: new Date(),
          ext: format.ext,
          frame: 0,
        };
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) s.chunks.push(e.data);
        };
        recorder.onerror = () => {
          setProblem({ kind: 'error', message: 'Recording stopped unexpectedly.' });
        };
        session.current = s;
        // Collect data every second, so a long recording isn't one huge buffer at the end.
        recorder.start(1000);
        setElapsed(0);
        setPhase('recording');
        watch(s);
      } catch (e) {
        for (const track of stream.getTracks()) track.stop();
        session.current = null;
        setProblem(micProblem(e));
        setPhase('idle');
      }
    },
    [watch],
  );

  const pause = useCallback(() => {
    const s = session.current;
    if (!s || s.recorder.state !== 'recording') return;
    s.recorder.pause();
    s.clock = pauseClock(s.clock, performance.now());
    setPhase('paused');
  }, []);

  const resume = useCallback(() => {
    const s = session.current;
    if (!s || s.recorder.state !== 'paused') return;
    s.recorder.resume();
    s.clock = resumeClock(s.clock, performance.now());
    setPhase('recording');
  }, []);

  const stop = useCallback(() => {
    const s = session.current;
    if (!s) return;
    const durationMs = elapsedMs(s.clock, performance.now());
    setPhase('saving');
    const finish = () => {
      release(s);
      session.current = null;
      setLevel(0);
      setElapsed(0);
      setPhase('idle');
      const type = s.recorder.mimeType || s.chunks[0]?.type || '';
      const blob = new Blob(s.chunks, type ? { type } : {});
      if (blob.size === 0) {
        setProblem({ kind: 'error', message: 'Nothing was recorded. Try again.' });
        return;
      }
      finished.current({
        blob,
        ext: s.ext || extensionForMime(type),
        durationMs,
        startedAt: s.startedAt,
      });
    };
    s.recorder.onstop = finish;
    if (s.recorder.state === 'inactive') finish();
    else s.recorder.stop();
  }, []);

  return {
    phase,
    elapsedMs: elapsed,
    level,
    problem,
    dismissProblem: () => setProblem(null),
    start,
    pause,
    resume,
    stop,
  };
}
