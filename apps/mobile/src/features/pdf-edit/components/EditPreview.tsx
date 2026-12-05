import { useState } from 'react';
import {
  Image,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import {
  HIGHLIGHT,
  isDrag,
  TEXT_COLORS,
  TEXT_LINE_HEIGHT,
  type Annotation,
  type EditTool,
} from '@everything/pdf/edit/annotations';
import {
  clamp01,
  hitTest,
  moveRect,
  rectFromDrag,
  type Point,
  type Rect,
} from '@everything/pdf/placement';

import { Text, useTheme } from '@/core/ui';

/** Used while the page renders: A4 portrait. */
const A4_ASPECT = 297 / 210;
/** Finger-sized margin for picking an edit, as a page fraction. */
const TOUCH_SLOP = 0.02;

/** `pageX`/`pageY`: where the finger went down on screen, to follow it from there. */
type Drag = { start: Point; current: Point; pageX: number; pageY: number } & (
  { mode: 'create' } | { mode: 'move'; id: string; orig: Rect }
);

type Props = {
  /** The page image and its pixel size (any scale; only the aspect matters). */
  image: { uri: string; width: number; height: number } | null;
  /** The page's displayed size in points (for text size). */
  pagePoints: { width: number; height: number };
  annotations: readonly Annotation[];
  imageUris: ReadonlyMap<string, string>;
  tool: EditTool;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onPlace: (start: Point, end: Point) => void;
  onMove: (id: string, rect: Rect) => void;
  disabled?: boolean;
};

const pct = (v: number) => `${v * 100}%` as const;
const boxStyle = (r: Rect): ViewStyle => ({
  position: 'absolute',
  left: pct(r.x),
  top: pct(r.y),
  width: pct(r.width),
  height: pct(r.height),
});

/**
 * The page with its edits where they will land in the PDF. Tap or drag on empty page to add
 * with the current tool; drag an edit to move it. Overlays ignore touches, so every touch is
 * measured against this view.
 */
export function EditPreview({
  image,
  pagePoints,
  annotations,
  imageUris,
  tool,
  selectedId,
  onSelect,
  onPlace,
  onMove,
  disabled,
}: Props) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<Drag | null>(null);
  const aspect = image
    ? image.height / image.width
    : pagePoints.height / pagePoints.width || A4_ASPECT;
  const height = width * aspect;

  /** A touch on this view (overlays ignore touches) as page fractions. */
  const at = (e: GestureResponderEvent): Point => ({
    x: clamp01(e.nativeEvent.locationX / width),
    y: clamp01(e.nativeEvent.locationY / height),
  });
  /** The drag's current point: its start moved by how far the finger went (page px). */
  const follow = (d: Drag, e: GestureResponderEvent): Point => ({
    x: clamp01(d.start.x + (e.nativeEvent.pageX - d.pageX) / width),
    y: clamp01(d.start.y + (e.nativeEvent.pageY - d.pageY) / height),
  });

  const begin = (e: GestureResponderEvent) => {
    const p = at(e);
    const { pageX, pageY } = e.nativeEvent;
    const hit = hitTest(
      annotations.map((a) => a.rect),
      p,
      TOUCH_SLOP,
    );
    if (hit >= 0) {
      const a = annotations[hit];
      onSelect(a.id);
      setDrag({ mode: 'move', id: a.id, orig: a.rect, start: p, current: p, pageX, pageY });
    } else {
      onSelect(null);
      setDrag({ mode: 'create', start: p, current: p, pageX, pageY });
    }
    // Returning true keeps the screen's ScrollView from taking over the gesture.
    return true;
  };

  const end = (e: GestureResponderEvent) => {
    setDrag(null);
    if (!drag) {
      // Lifted before the grant re-rendered: a quick tap.
      const p = at(e);
      if (
        hitTest(
          annotations.map((a) => a.rect),
          p,
          TOUCH_SLOP,
        ) < 0
      )
        onPlace(p, p);
      return;
    }
    const p = follow(drag, e);
    if (drag.mode === 'move') {
      if (isDrag(drag.start, p)) {
        onMove(drag.id, moveRect(drag.orig, p.x - drag.start.x, p.y - drag.start.y));
      }
    } else {
      onPlace(drag.start, p);
    }
  };

  const rectOf = (a: Annotation): Rect =>
    drag?.mode === 'move' && drag.id === a.id
      ? moveRect(drag.orig, drag.current.x - drag.start.x, drag.current.y - drag.start.y)
      : a.rect;
  const draft =
    drag?.mode === 'create' && tool !== 'text' && isDrag(drag.start, drag.current)
      ? rectFromDrag(drag.start, drag.current)
      : null;

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <View
          onStartShouldSetResponder={() => !disabled}
          onStartShouldSetResponderCapture={() => !disabled}
          onMoveShouldSetResponderCapture={() => drag !== null}
          onResponderTerminationRequest={() => false}
          onResponderGrant={begin}
          onResponderMove={(e) => {
            if (drag) setDrag({ ...drag, current: follow(drag, e) });
          }}
          onResponderRelease={end}
          onResponderTerminate={() => setDrag(null)}
          accessibilityLabel="Page editor. Tap or drag to add; drag an edit to move it."
          style={[styles.page, { width, height, borderColor: t.border }]}
        >
          {image ? (
            <Image
              source={{ uri: image.uri }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
          ) : null}
          {annotations.map((a) => {
            const r = rectOf(a);
            const ring = a.id === selectedId ? { borderWidth: 2, borderColor: t.accent } : null;
            switch (a.kind) {
              case 'text':
                return (
                  <View key={a.id} pointerEvents="none" style={[boxStyle(r), ring]}>
                    <Text
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        width: width * (1 - r.x),
                        fontSize: (a.size / pagePoints.width) * width,
                        lineHeight: (a.size / pagePoints.width) * width * TEXT_LINE_HEIGHT,
                        color: TEXT_COLORS[a.color].hex,
                      }}
                    >
                      {a.text}
                    </Text>
                  </View>
                );
              case 'image': {
                const uri = imageUris.get(a.imageId);
                return uri ? (
                  <View key={a.id} pointerEvents="none" style={[boxStyle(r), ring]}>
                    <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="stretch" />
                  </View>
                ) : null;
              }
              case 'highlight':
                return (
                  <View
                    key={a.id}
                    pointerEvents="none"
                    style={[
                      boxStyle(r),
                      { backgroundColor: HIGHLIGHT.hex, opacity: HIGHLIGHT.opacity },
                      ring,
                    ]}
                  />
                );
              case 'whiteout':
                return (
                  <View
                    key={a.id}
                    pointerEvents="none"
                    style={[boxStyle(r), styles.whiteout, ring]}
                  />
                );
              case 'redact':
                return (
                  <View
                    key={a.id}
                    pointerEvents="none"
                    style={[boxStyle(r), styles.redact, ring]}
                  />
                );
            }
          })}
          {draft ? <View pointerEvents="none" style={[boxStyle(draft), styles.draft]} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { borderWidth: 1, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  whiteout: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#999999',
  },
  redact: { backgroundColor: '#000000' },
  draft: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#111111' },
});
