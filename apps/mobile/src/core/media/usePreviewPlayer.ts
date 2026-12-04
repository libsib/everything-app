import { useEventListener } from 'expo';
import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { useState } from 'react';

function setCurrentTime(player: VideoPlayer, sec: number) {
  player.currentTime = sec;
}

/**
 * Muted preview player that reports its position and duration in ms.
 * `size` is the track's coded size: on Android it ignores rotation metadata, so a portrait
 * phone video can report 1920×1080. Don't use it for output math.
 */
export function usePreviewPlayer(sourceUri: string | null) {
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const player = useVideoPlayer(sourceUri, (p) => {
    p.timeUpdateEventInterval = 0.1;
    p.muted = true;
    p.loop = true;
  });

  useEventListener(player, 'sourceLoad', (payload) => {
    setDurationMs(Math.round(payload.duration * 1000));
    const track = payload.availableVideoTracks[0];
    if (track) setSize({ width: track.size.width, height: track.size.height });
  });

  useEventListener(player, 'timeUpdate', (payload) => {
    setCurrentTimeMs(Math.round(payload.currentTime * 1000));
  });

  const seekTo = (ms: number) => {
    setCurrentTimeMs(ms);
    setCurrentTime(player, ms / 1000);
  };

  return { player, currentTimeMs, durationMs, size, seekTo };
}
