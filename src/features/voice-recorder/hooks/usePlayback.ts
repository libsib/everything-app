import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback, useState } from 'react';

/** One shared player for the recordings list. */
export function usePlayback() {
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const [currentUri, setCurrentUri] = useState<string | null>(null);

  const toggle = useCallback(
    async (uri: string) => {
      if (uri === currentUri) {
        if (player.playing) {
          player.pause();
          return;
        }
        if (player.duration > 0 && player.currentTime >= player.duration - 0.1) {
          await player.seekTo(0);
        }
        player.play();
        return;
      }
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      player.replace({ uri });
      setCurrentUri(uri);
      player.play();
    },
    [player, currentUri],
  );

  /** Stops and unloads, e.g. before recording or when the file is renamed/deleted. */
  const stop = useCallback(() => {
    player.pause();
    player.replace(null);
    setCurrentUri(null);
  }, [player]);

  return {
    currentUri,
    playing: currentUri !== null && status.playing,
    positionMs: currentUri ? status.currentTime * 1000 : 0,
    durationMs: currentUri ? status.duration * 1000 : 0,
    toggle,
    stop,
  };
}
