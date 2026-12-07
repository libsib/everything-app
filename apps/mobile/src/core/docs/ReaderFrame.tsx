/**
 * Full-screen ("immersive") reading for the document viewers. In full screen the Stack header,
 * the status bar and the viewer's own bars are hidden so the page fills the screen; a short tap
 * on the page shows or hides the same bars as a slim overlay. Android Back leaves full screen
 * first. Leaving the screen (or another screen opening on top) restores everything.
 *
 * The Android navigation bar stays: hiding it needs expo-navigation-bar, which isn't installed.
 */
import { useFocusEffect, useNavigation } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '../ui/IconButton';
import { spacing, useTheme } from '../ui/theme';

/** A touch that moves less than this (dp) and ends within TAP_MS is a tap, not a scroll. */
const TAP_SLOP = 10;
const TAP_MS = 300;

export function useImmersive() {
  const navigation = useNavigation();
  const [on, setOn] = useState(false);
  const [controls, setControls] = useState(false);

  useEffect(() => {
    navigation.setOptions({ headerShown: !on });
  }, [navigation, on]);
  // The screen may go on without the viewer (back to its recent list): show the header again.
  useEffect(() => () => navigation.setOptions({ headerShown: true }), [navigation]);

  // Back leaves full screen instead of the screen.
  useEffect(() => {
    if (!on) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOn(false);
      return true;
    });
    return () => sub.remove();
  }, [on]);

  // Another screen on top (or leaving) ends full screen.
  useFocusEffect(useCallback(() => () => setOn(false), []));

  const toggle = useCallback(() => {
    setOn((v) => !v);
    setControls(false);
  }, []);
  const toggleControls = useCallback(() => setControls((v) => !v), []);

  return { on, controls, toggle, toggleControls };
}

export type Immersive = ReturnType<typeof useImmersive>;

/** The full-screen button for a viewer's toolbar. */
export function FullScreenButton({ immersive }: { immersive: Immersive }) {
  return (
    <IconButton
      icon={immersive.on ? 'fullscreen-exit' : 'fullscreen'}
      label={immersive.on ? 'Exit full screen' : 'Full screen'}
      onPress={immersive.toggle}
    />
  );
}

type Props = {
  immersive: Immersive;
  /** Reading surface colour (also the bars' background). */
  background: string;
  /** Controls above the content (put a FullScreenButton in it). */
  toolbar: ReactNode;
  /** Optional controls below the content (prev / next). */
  bottomBar?: ReactNode;
  children: ReactNode;
};

/**
 * Lays out a viewer: toolbar, content, bottom bar. In full screen the content fills the screen
 * and the bars float over it while shown; a short tap on the content shows or hides them.
 */
export function ReaderFrame({ immersive, background, toolbar, bottomBar, children }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const touch = useRef<{ x: number; y: number; at: number } | null>(null);
  const { on, controls, toggleControls } = immersive;

  const onTouchStart = (e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    touch.current = { x: pageX, y: pageY, at: Date.now() };
  };
  const onTouchEnd = (e: GestureResponderEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!on || !start || e.nativeEvent.touches.length > 0) return;
    const { pageX, pageY } = e.nativeEvent;
    const still = Math.hypot(pageX - start.x, pageY - start.y) < TAP_SLOP;
    if (still && Date.now() - start.at < TAP_MS) toggleControls();
  };

  const bar = { backgroundColor: on ? `${t.bg}F2` : t.bg, borderColor: t.border };
  const showBars = !on || controls;

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: background, paddingBottom: on || bottomBar ? 0 : insets.bottom },
      ]}
    >
      {on && <StatusBar hidden />}
      {showBars && (
        <View
          style={[
            styles.toolbar,
            bar,
            on && [styles.floatTop, { paddingTop: insets.top + spacing.xs }],
          ]}
        >
          {toolbar}
        </View>
      )}
      <View style={styles.content} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {children}
      </View>
      {bottomBar && showBars && (
        <View
          style={[
            styles.bottomBar,
            bar,
            { paddingBottom: insets.bottom + spacing.xs },
            on && styles.floatBottom,
          ]}
        >
          {bottomBar}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  floatTop: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  floatBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 1 },
});
