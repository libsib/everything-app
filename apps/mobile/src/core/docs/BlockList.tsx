import { useCallback, useEffect, useRef, type ReactElement } from 'react';
import { FlatList, StyleSheet, View, type ListViewToken } from 'react-native';
import type { Block } from '@everything/docs';

import { BlockView } from './BlockView';
import type { ReadingTheme } from './readingSettings';
import type { ResourceFiles } from './resources';

type Props = {
  blocks: readonly Block[];
  fontSize: number;
  theme: ReadingTheme;
  images: ResourceFiles;
  /** Block to scroll to on mount (a saved reading position). */
  initialBlock?: number;
  /** Called with the first visible block as the reader scrolls. */
  onFirstVisible?: (block: number) => void;
  header?: ReactElement;
  footer?: ReactElement;
  /** Edge to edge, for comic pages. */
  compact?: boolean;
};

const VIEWABILITY = { itemVisiblePercentThreshold: 10 };

/** A virtualized column of document blocks, so long documents stay smooth. */
export function BlockList({
  blocks,
  fontSize,
  theme,
  images,
  initialBlock,
  onFirstVisible,
  header,
  footer,
  compact,
}: Props) {
  const list = useRef<FlatList<Block>>(null);
  const onFirstVisibleRef = useRef(onFirstVisible);
  useEffect(() => {
    onFirstVisibleRef.current = onFirstVisible;
  }, [onFirstVisible]);

  // Block heights aren't known up front, so restoring scrolls by index and retries once the
  // list has measured enough rows (the standard onScrollToIndexFailed pattern).
  useEffect(() => {
    const index = Math.min(initialBlock ?? 0, blocks.length - 1);
    if (index <= 0) return;
    const id = setTimeout(() => list.current?.scrollToIndex({ index, animated: false }), 50);
    return () => clearTimeout(id);
    // Only on mount: later block changes remount the list (keyed by the caller).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // FlatList needs this callback to never change.
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
      const first = viewableItems.find((v) => v.index != null);
      if (first?.index != null) onFirstVisibleRef.current?.(first.index);
    },
    [],
  );

  const renderItem = useCallback(
    ({ item }: { item: Block }) => (
      <BlockView block={item} fontSize={fontSize} theme={theme} images={images} />
    ),
    [fontSize, theme, images],
  );

  return (
    <FlatList
      ref={list}
      data={blocks as Block[]}
      renderItem={renderItem}
      keyExtractor={(_, i) => String(i)}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      ItemSeparatorComponent={Separator}
      contentContainerStyle={[
        compact ? styles.compact : styles.content,
        { backgroundColor: theme.bg },
      ]}
      style={{ backgroundColor: theme.bg }}
      onViewableItemsChanged={onViewableItemsChanged}
      viewabilityConfig={VIEWABILITY}
      initialNumToRender={12}
      windowSize={9}
      onScrollToIndexFailed={(info) => {
        list.current?.scrollToOffset({
          offset: info.averageItemLength * info.index,
          animated: false,
        });
        setTimeout(() => list.current?.scrollToIndex({ index: info.index, animated: false }), 100);
      }}
    />
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingVertical: 16, paddingBottom: 48 },
  compact: { paddingBottom: 48 },
  separator: { height: 12 },
});
