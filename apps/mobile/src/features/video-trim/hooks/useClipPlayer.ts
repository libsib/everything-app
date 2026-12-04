import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { useState } from 'react';

function setPlayerProp<K extends 'currentTime' | 'muted'>(
  player: VideoPlayer,
  key: K,
  value: VideoPlayer[K],
) {
  player[key] = value;
}

/**
 * Wraps expo-video's VideoPlayer so playback mutations live inside the hook
 * that constructs the player (keeps React Compiler immutability checks happy).
 */
export function useClipPlayer({
  sourceUri,
  startMs,
  endMs,
  loopClip,
  muted,
  onDuration,
}: {
  sourceUri: string | null;
  startMs: number;
  endMs: number;
  loopClip: boolean;
  muted: boolean;
  onDuration: (ms: number) => void;
}) {
  const [currentTimeMs, setCurrentTimeMs] = useState(0);

  const player = useVideoPlayer(sourceUri, (p) => {
    p.timeUpdateEventInterval = 0.1;
    p.muted = muted;
  });

  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  useEventListener(player, 'sourceLoad', (payload) => {
    if (payload.duration > 0) {
      onDuration(Math.round(payload.duration * 1000));
    }
  });

  useEventListener(player, 'timeUpdate', (payload) => {
    const ms = Math.round(payload.currentTime * 1000);
    setCurrentTimeMs(ms);
    if (endMs > startMs && ms >= endMs && player.playing) {
      setPlayerProp(player, 'currentTime', startMs / 1000);
      if (!loopClip) player.pause();
    }
  });

  const seekTo = (ms: number) => {
    setCurrentTimeMs(ms);
    setPlayerProp(player, 'currentTime', ms / 1000);
  };

  const togglePlay = () => {
    if (isPlaying) {
      player.pause();
      return;
    }
    if (currentTimeMs < startMs || currentTimeMs >= endMs) {
      seekTo(startMs);
    }
    player.play();
  };

  const pause = () => {
    if (isPlaying) player.pause();
  };

  const setMuted = (nextMuted: boolean) => {
    setPlayerProp(player, 'muted', nextMuted);
  };

  return { player, isPlaying, currentTimeMs, seekTo, togglePlay, pause, setMuted };
}
