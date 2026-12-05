import { useEvent } from 'expo';
import { useVideoPlayer } from 'expo-video';

/**
 * Play/pause for a local audio file or a video's sound: expo-video's player plays both
 * without rendering a VideoView. Starts from the top on each play after it ended.
 */
export function usePlayToggle(uri: string | null) {
  const player = useVideoPlayer(uri);
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  const toggle = () => {
    if (isPlaying) {
      player.pause();
      return;
    }
    if (player.duration > 0 && player.currentTime >= player.duration - 0.05) player.replay();
    else player.play();
  };

  const stop = () => {
    if (isPlaying) player.pause();
  };

  return { isPlaying, toggle, stop };
}
