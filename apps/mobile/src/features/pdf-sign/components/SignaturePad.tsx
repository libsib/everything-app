import { useState } from 'react';
import {
  Modal,
  PanResponder,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  INK,
  INK_OPTIONS,
  PEN_WIDTH,
  strokePath,
  type InkColor,
  type Point,
  type Signature,
  type Stroke,
} from '@everything/pdf/sign';

import { Button, radius, Segmented, spacing, Text, useTheme } from '@/core/ui';

type Props = {
  visible: boolean;
  initial: Signature | null;
  onDone: (signature: Signature) => void;
  onCancel: () => void;
};

/**
 * Full-screen signature pad. It lives in a Modal so drawing never fights the tool screen's
 * ScrollView for the touch.
 */
export function SignaturePad({ visible, initial, onDone, onCancel }: Props) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      {visible && <Editor initial={initial} onDone={onDone} onCancel={onCancel} />}
    </Modal>
  );
}

/** Skip points closer than this (pad px) to keep paths small. */
const MIN_STEP = 1.5;

function Editor({ initial, onDone, onCancel }: Omit<Props, 'visible'>) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [strokes, setStrokes] = useState<Stroke[]>(() => initial?.strokes ?? []);
  const [color, setColor] = useState<InkColor>(() => initial?.color ?? 'black');
  const [size, setSize] = useState({ width: 0, height: 0 });

  const [responder] = useState(() => {
    const pointOf = (e: GestureResponderEvent): Point => ({
      x: e.nativeEvent.locationX,
      y: e.nativeEvent.locationY,
    });
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const p = pointOf(e);
        setStrokes((prev) => [...prev, [p]]);
      },
      onPanResponderMove: (e) => {
        const p = pointOf(e);
        setStrokes((prev) => {
          const last = prev[prev.length - 1];
          const tail = last?.[last.length - 1];
          if (!last || !tail || Math.hypot(p.x - tail.x, p.y - tail.y) < MIN_STEP) return prev;
          return [...prev.slice(0, -1), [...last, p]];
        });
      },
    });
  });

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ width, height });
  };

  const empty = strokes.length === 0;

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: t.bg,
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + spacing.md,
        },
      ]}
    >
      <Text variant="heading">Draw your signature</Text>
      <Text muted>Sign inside the box with your finger.</Text>

      <View
        style={[styles.pad, { borderColor: t.border }]}
        onLayout={onLayout}
        {...responder.panHandlers}
      >
        <View pointerEvents="none" style={[styles.baseline, { borderColor: '#CBD5E1' }]} />
        {size.width > 0 && (
          <Svg pointerEvents="none" width={size.width} height={size.height}>
            {strokes.map((s, i) => (
              <Path
                key={i}
                d={strokePath(s)}
                stroke={INK[color].hex}
                strokeWidth={PEN_WIDTH}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ))}
          </Svg>
        )}
      </View>

      <Segmented options={INK_OPTIONS} value={color} onChange={setColor} />

      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label="Undo"
            icon="undo"
            variant="secondary"
            disabled={empty}
            onPress={() => setStrokes((prev) => prev.slice(0, -1))}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label="Clear"
            icon="eraser"
            variant="secondary"
            disabled={empty}
            onPress={() => setStrokes([])}
          />
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.flex}>
          <Button label="Cancel" variant="secondary" onPress={onCancel} />
        </View>
        <View style={styles.flex}>
          <Button
            label="Use signature"
            disabled={empty}
            onPress={() => onDone({ strokes, color })}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: spacing.md, gap: spacing.md },
  pad: {
    height: 240,
    borderWidth: 1,
    borderRadius: radius.md,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  baseline: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: 60,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
  },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
