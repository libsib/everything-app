import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { useRef, useState } from 'react';

function setCurrentTime(player: VideoPlayer, sec: number) {
  player.currentTime = sec;
}

/**
 * Audio-only preview: expo-video's player plays audio files (and a video's sound track)
 * fine without ever rendering a VideoView.
 */
export function useAudioPreview(sourceUri: string | null, onDuration: (ms: number) => void) {
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  /** When set, playback pauses once it reaches this time (selection preview). */
  const stopAtMs = useRef<number | null>(null);

  const player = useVideoPlayer(sourceUri, (p) => {
    p.timeUpdateEventInterval = 0.1;
  });

  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  useEventListener(player, 'sourceLoad', (payload) => {
    setCurrentTimeMs(0);
    if (payload.duration > 0) onDuration(Math.round(payload.duration * 1000));
  });

  useEventListener(player, 'timeUpdate', (payload) => {
    const ms = Math.round(payload.currentTime * 1000);
    setCurrentTimeMs(ms);
    const stop = stopAtMs.current;
    if (stop !== null && ms >= stop && player.playing) {
      stopAtMs.current = null;
      player.pause();
    }
  });

  const seekTo = (ms: number) => {
    setCurrentTimeMs(ms);
    setCurrentTime(player, ms / 1000);
  };

  /** Plays [startMs, endMs] once. */
  const playRange = (startMs: number, endMs: number) => {
    stopAtMs.current = endMs;
    seekTo(startMs);
    player.play();
  };

  const togglePlay = () => {
    stopAtMs.current = null;
    if (isPlaying) player.pause();
    else player.play();
  };

  const pause = () => {
    stopAtMs.current = null;
    if (isPlaying) player.pause();
  };

  return { currentTimeMs, isPlaying, seekTo, playRange, togglePlay, pause };
}
