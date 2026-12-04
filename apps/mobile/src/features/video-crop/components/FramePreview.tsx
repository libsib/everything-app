import { useEvent } from 'expo';
import { VideoView, type VideoPlayer } from 'expo-video';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, radius, useTheme } from '@/core/ui';
import type { PadBackground, PreviewLayout, Rotation } from '@everything/media/ffmpeg/video-crop';

const MAX_HEIGHT = 380;
const MASK = 'rgba(0,0,0,0.6)';
const PAD_COLORS: Record<PadBackground, string> = {
  black: '#000000',
  white: '#ffffff',
  blur: '#4a4f57',
};

type Props = {
  player: VideoPlayer;
  /** null until the upright size is known: shows the plain video. */
  layout: PreviewLayout | null;
  rotation: Rotation;
  flipH: boolean;
  flipV: boolean;
  background: PadBackground;
};

/**
 * Approximate live preview: the video is rotated/flipped with view transforms and the kept
 * region is framed by a translucent mask (crop) or shown inside its padded canvas (fit).
 */
export function FramePreview({ player, layout, rotation, flipH, flipV, background }: Props) {
  const t = useTheme();
  const [containerWidth, setContainerWidth] = useState(0);
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  const aspect = layout?.aspect ?? 16 / 9;
  const width = Math.min(containerWidth, MAX_HEIGHT * aspect);
  const height = width / aspect;

  const togglePlay = () => {
    if (player.playing) player.pause();
    else player.play();
  };

  let video = null;
  let mask = null;
  if (width > 0 && layout) {
    const vx = layout.video.x * width;
    const vy = layout.video.y * height;
    const vw = layout.video.width * width;
    const vh = layout.video.height * height;
    const quarter = rotation === 90 || rotation === 270;
    // The view is laid out un-rotated, then turned into the target rect.
    const iw = quarter ? vh : vw;
    const ih = quarter ? vw : vh;
    video = (
      <VideoView
        player={player}
        nativeControls={false}
        contentFit="fill"
        // Android SurfaceView ignores view transforms; TextureView honours them.
        surfaceType="textureView"
        style={{
          position: 'absolute',
          left: vx + (vw - iw) / 2,
          top: vy + (vh - ih) / 2,
          width: iw,
          height: ih,
          transform: [
            { scaleX: flipH ? -1 : 1 },
            { scaleY: flipV ? -1 : 1 },
            { rotate: `${rotation}deg` },
          ],
        }}
      />
    );

    if (layout.keep) {
      const k = layout.keep;
      const kx = k.x * width;
      const ky = k.y * height;
      const kw = k.width * width;
      const kh = k.height * height;
      mask = (
        <>
          <View style={[styles.mask, { left: 0, top: 0, width, height: ky }]} />
          <View style={[styles.mask, { left: 0, top: ky + kh, width, height: height - ky - kh }]} />
          <View style={[styles.mask, { left: 0, top: ky, width: kx, height: kh }]} />
          <View
            style={[styles.mask, { left: kx + kw, top: ky, width: width - kx - kw, height: kh }]}
          />
          <View
            style={[
              styles.frame,
              { left: kx, top: ky, width: kw, height: kh, borderColor: t.accent },
            ]}
          />
        </>
      );
    }
  } else if (width > 0) {
    video = (
      <VideoView
        player={player}
        nativeControls={false}
        contentFit="contain"
        surfaceType="textureView"
        style={StyleSheet.absoluteFill}
      />
    );
  }

  const bg = layout && !layout.keep ? PAD_COLORS[background] : t.surface;

  return (
    <View style={styles.container} onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause preview' : 'Play preview'}
        onPress={togglePlay}
        style={[styles.box, { width, height, backgroundColor: bg }]}
      >
        {video}
        {mask}
        {!isPlaying && width > 0 && (
          <View style={styles.playBadge} pointerEvents="none">
            <Icon name="play" size={28} color="#ffffff" />
          </View>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', alignItems: 'center' },
  box: { overflow: 'hidden', borderRadius: radius.md },
  mask: { position: 'absolute', backgroundColor: MASK },
  frame: { position: 'absolute', borderWidth: 2 },
  playBadge: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    marginTop: -24,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
