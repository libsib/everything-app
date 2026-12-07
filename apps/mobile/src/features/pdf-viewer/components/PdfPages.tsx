import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  PixelRatio,
  ScrollView,
  StyleSheet,
  View,
  type ListViewToken,
} from 'react-native';

import { Icon, useTheme } from '@/core/ui';

import { usePageImages } from '../hooks/usePageImages';
import type { ViewablePdf } from '../lib/pages';

const GAP = 8;
const PAD = 8;
/** Widest page image we render, in pixels (memory grows with the square of this). */
const MAX_RENDER_WIDTH = 2000;
const VIEWABILITY = { itemVisiblePercentThreshold: 1 };

type Props = {
  pdf: ViewablePdf;
  /** Viewport size in dp. */
  width: number;
  height: number;
  /** 1 = fit width. */
  zoom: number;
  initialPage: number;
  /** Changing `seq` scrolls to `page`. */
  jump: { page: number; seq: number };
  onPageChange: (page: number) => void;
};

/**
 * All pages in a vertical list, laid out from their sizes up front so any page can be reached
 * at once; only pages near the screen are rendered. Zoomed in, the list scrolls sideways too.
 */
export function PdfPages({ pdf, width, height, zoom, initialPage, jump, onPageChange }: Props) {
  const t = useTheme();
  const list = useRef<FlatList<number>>(null);
  const page = useRef(initialPage);
  const contentWidth = width * zoom;
  const pageWidth = contentWidth - PAD * 2;
  const renderWidth = Math.min(Math.round(pageWidth * PixelRatio.get()), MAX_RENDER_WIDTH);
  const images = usePageImages(pdf.uri, pdf.pages.length, renderWidth);
  const { show } = images;

  const layout = useMemo(() => {
    const heights = pdf.pages.map((p) => (pageWidth * p.height) / p.width);
    const offsets: number[] = [];
    let y = PAD;
    for (const h of heights) {
      offsets.push(y);
      y += h + GAP;
    }
    return { heights, offsets };
  }, [pdf.pages, pageWidth]);

  const data = useMemo(() => pdf.pages.map((_, i) => i), [pdf.pages]);

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: layout.heights[index] + GAP,
      offset: layout.offsets[index],
      index,
    }),
    [layout],
  );

  const onPageChangeRef = useRef(onPageChange);
  useEffect(() => {
    onPageChangeRef.current = onPageChange;
  }, [onPageChange]);
  const showRef = useRef(show);
  useEffect(() => {
    showRef.current = show;
  }, [show]);

  // FlatList needs this callback to never change.
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
      const shown = viewableItems.map((v) => v.index).filter((i): i is number => i != null);
      if (!shown.length) return;
      const first = Math.min(...shown);
      const last = Math.max(...shown);
      showRef.current(first, last);
      page.current = first;
      onPageChangeRef.current(first);
    },
    [],
  );

  // Keep the same page in view when zooming, and jump on request.
  useEffect(() => {
    list.current?.scrollToIndex({ index: page.current, animated: false });
  }, [zoom]);
  useEffect(() => {
    if (jump.seq > 0) list.current?.scrollToIndex({ index: jump.page, animated: false });
  }, [jump]);

  const renderItem = ({ item }: { item: number }) => {
    const img = images.get(item);
    return (
      <View
        accessible
        accessibilityLabel={`Page ${item + 1}`}
        style={[styles.page, { width: pageWidth, height: layout.heights[item] }]}
      >
        {img && 'uri' in img ? (
          <Image source={{ uri: img.uri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
        ) : img ? (
          <Icon name="file-alert-outline" color={t.muted} />
        ) : (
          <ActivityIndicator color="#999" />
        )}
      </View>
    );
  };

  return (
    <ScrollView
      horizontal
      scrollEnabled={zoom > 1}
      bounces={false}
      contentContainerStyle={{ width: contentWidth }}
    >
      <FlatList
        ref={list}
        style={{ width: contentWidth, height }}
        contentContainerStyle={styles.content}
        data={data}
        extraData={images}
        renderItem={renderItem}
        keyExtractor={(i) => String(i)}
        getItemLayout={getItemLayout}
        initialScrollIndex={Math.min(initialPage, data.length - 1)}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={5}
        ItemSeparatorComponent={Separator}
      />
    </ScrollView>
  );
}

function Separator() {
  return <View style={{ height: GAP }} />;
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: PAD, paddingVertical: PAD },
  page: {
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
