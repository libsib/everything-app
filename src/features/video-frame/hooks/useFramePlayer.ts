import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { useState } from 'react';

function setCurrentTime(player: VideoPlayer, seconds: number) {
  player.currentTime = seconds;
}

/**
 * Wraps expo-video's VideoPlayer for frame picking: play/pause and precise seeking.
 * Mutations live in this hook so React Compiler immutability checks stay happy.
 */
export function useFramePlayer({
  sourceUri,
  onDuration,
}: {
  sourceUri: string | null;
  onDuration: (ms: number) => void;
}) {
  const [positionMs, setPositionMs] = useState(0);

  const player = useVideoPlayer(sourceUri, (p) => {
    p.timeUpdateEventInterval = 0.1;
    p.muted = true;
  });

  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  useEventListener(player, 'sourceLoad', (payload) => {
    setPositionMs(0);
    if (payload.duration > 0) onDuration(Math.round(payload.duration * 1000));
  });

  useEventListener(player, 'timeUpdate', (payload) => {
    setPositionMs(Math.round(payload.currentTime * 1000));
  });

  useEventListener(player, 'playingChange', (payload) => {
    // Land on the exact paused position, not the last 100 ms tick.
    if (!payload.isPlaying) setPositionMs(Math.round(player.currentTime * 1000));
  });

  const seekTo = (ms: number) => {
    const next = Math.max(0, Math.round(ms));
    setPositionMs(next);
    setCurrentTime(player, next / 1000);
  };

  const togglePlay = () => {
    if (isPlaying) player.pause();
    else player.play();
  };

  /** Pauses and returns the player's exact current position. */
  const freeze = () => {
    if (isPlaying) player.pause();
    const ms = Math.round(player.currentTime * 1000);
    setPositionMs(ms);
    return ms;
  };

  return { player, isPlaying, positionMs, seekTo, togglePlay, freeze };
}
