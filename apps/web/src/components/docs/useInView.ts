import { useEffect, useState, type RefObject } from 'react';

/**
 * True while `ref` is within `margin` of the visible part of `root` (the scroll container; null
 * for the window). Used to render pages and images only when they are about to be seen.
 */
export function useInView(
  ref: RefObject<Element | null>,
  root: Element | null,
  margin = '800px 0px',
  /** Stay true once it has been near (images keep their URL until unmounted). */
  once = false,
): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const near = entries.some((e) => e.isIntersecting);
        setInView(near);
        if (near && once) observer.disconnect();
      },
      { root, rootMargin: margin },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, root, margin, once]);
  return inView;
}
