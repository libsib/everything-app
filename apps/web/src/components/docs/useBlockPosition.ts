import { useEffect, useRef } from 'react';

import { scrollToBlock, topBlock } from './position';

/**
 * Keeps a reading position as "first block on screen": scrolls `container` to `start` (block
 * index) whenever `start` changes (a new object), and reports the top block while scrolling.
 */
export function useBlockPosition(
  container: HTMLElement | null,
  start: { block: number },
  onBlock: (block: number) => void,
) {
  const report = useRef(onBlock);
  useEffect(() => {
    report.current = onBlock;
  }, [onBlock]);

  useEffect(() => {
    if (!container) return;
    // After this render's blocks are laid out.
    const frame = requestAnimationFrame(() => {
      if (start.block > 0) scrollToBlock(container, start.block);
      else container.scrollTop = 0;
    });
    return () => cancelAnimationFrame(frame);
  }, [container, start]);

  useEffect(() => {
    if (!container) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const block = topBlock(container);
        if (block !== null) report.current(block);
      });
    };
    container.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      container.removeEventListener('scroll', onScroll);
    };
  }, [container]);
}
