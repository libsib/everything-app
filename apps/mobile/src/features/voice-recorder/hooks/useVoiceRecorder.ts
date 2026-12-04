import {
  AudioModule,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';

import { meteringToLevel } from '../lib/catalog';
import { qualityOptions, type QualityId } from '../lib/presets';
import { saveRecording } from '../lib/storage';

const KEEP_AWAKE_TAG = 'voice-recorder';

export type RecorderPhase = 'idle' | 'recording' | 'paused' | 'saving';

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/**
 * Wraps expo-audio recording: permission, audio session, pause/resume and
 * saving the finished file into the recordings folder.
 */
export function useVoiceRecorder(quality: QualityId, onSaved: (fileName: string) => void) {
  const recorder = useAudioRecorder(qualityOptions(quality));
  const status = useAudioRecorderState(recorder, 100);
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef(new Date());

  useEffect(
    () => () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    },
    [],
  );

  const start = useCallback(async () => {
    setError(null);
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      setPermissionDenied(!permission.granted);
      if (!permission.granted) return;

      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      startedAt.current = new Date();
      setPhase('recording');
      activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    } catch (e) {
      setError(message(e, 'Could not start recording'));
    }
  }, [recorder]);

  const pause = useCallback(() => {
    recorder.pause();
    setPhase('paused');
  }, [recorder]);

  const resume = useCallback(() => {
    recorder.record();
    setPhase('recording');
  }, [recorder]);

  const stop = useCallback(async () => {
    setPhase('saving');
    try {
      const durationMs = recorder.getStatus().durationMillis;
      await recorder.stop();
      if (!recorder.uri) throw new Error('Recording failed');
      onSaved(await saveRecording(recorder.uri, durationMs, startedAt.current));
    } catch (e) {
      setError(message(e, 'Could not save recording'));
    } finally {
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      // Leave record mode so playback uses the speaker, not the earpiece (iOS).
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      setPhase('idle');
    }
  }, [recorder, onSaved]);

  const active = phase === 'recording' || phase === 'paused';

  return {
    phase,
    elapsedMs: active ? status.durationMillis : 0,
    level: phase === 'recording' ? meteringToLevel(status.metering) : 0,
    permissionDenied,
    error,
    start,
    pause,
    resume,
    stop,
  };
}
