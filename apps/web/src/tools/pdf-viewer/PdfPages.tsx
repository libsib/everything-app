import { useEffect, useRef, useState, type ReactNode } from 'react';

import { ReaderFrame } from '../../components/docs';

import { pageSize, type PdfPreviewDoc } from '../../components/pdf';
import { Button } from '../../components/ui';
import { stepZoom, ZOOMS } from './lib/search';
import { PdfPage } from './PdfPage';
import { PageJump } from './PageJump';
import { SearchPanel } from './SearchPanel';

type Props = {
  title: string;
  subtitle: string;
  onClose: () => void;
  /** Notes shown above the pages (outside full screen). */
  notes?: ReactNode;
  doc: PdfPreviewDoc;
  pages: number;
  /** Page to start on (0-based), e.g. where the reader left off. */
  initialPage: number;
  onPage: (page: number) => void;
};

const PADDING = 16;
const GAP = 12;

/** The page at a third of the way down the visible area (binary search on page offsets). */
function pageAt(box: HTMLElement): number {
  const items = box.querySelectorAll<HTMLElement>('[data-page]');
  const y = box.scrollTop + box.clientHeight / 3;
  let lo = 0;
  let hi = items.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (items[mid].offsetTop <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function scrollToPage(box: HTMLElement, page: number) {
  const el = box.querySelector<HTMLElement>(`[data-page="${page}"]`);
  if (el) box.scrollTop = el.offsetTop - PADDING;
}

/** The pages in a scrolling column with page number, jump, zoom and text search. */
export function PdfPages({
  title,
  subtitle,
  onClose,
  notes,
  doc,
  pages,
  initialPage,
  onPage,
}: Props) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [fitWidth, setFitWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [current, setCurrent] = useState(initialPage);
  const [ratio, setRatio] = useState<number | null>(null);
  const currentRef = useRef(initialPage);
  const report = useRef(onPage);
  useEffect(() => {
    report.current = onPage;
  }, [onPage]);

  // Page 1's shape stands in for pages that haven't been drawn yet.
  useEffect(() => {
    void pageSize(doc, 0).then(
      (s) => setRatio(s.height / s.width),
      () => setRatio(Math.SQRT2),
    );
  }, [doc]);

  useEffect(() => {
    if (!box) return;
    const observer = new ResizeObserver(() => setFitWidth(box.clientWidth - PADDING * 2));
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);

  const width = Math.max(100, Math.round(fitWidth * zoom));
  const ready = !!box && ratio !== null && fitWidth > 0;

  // Start where the reader left off, and keep the same page in view when zooming or resizing.
  useEffect(() => {
    if (ready) scrollToPage(box, currentRef.current);
  }, [ready, box, zoom, fitWidth]);

  useEffect(() => {
    if (!box) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const page = pageAt(box);
        if (page === currentRef.current) return;
        currentRef.current = page;
        setCurrent(page);
        report.current(page);
      });
    };
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      box.removeEventListener('scroll', onScroll);
    };
  }, [box]);

  const jump = (page: number) => {
    if (!box || page < 0 || page >= pages) return;
    currentRef.current = page;
    setCurrent(page);
    report.current(page);
    scrollToPage(box, page);
  };

  const toolbar = (
    <>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          icon="chevron-left"
          aria-label="Previous page"
          disabled={current === 0}
          onClick={() => jump(current - 1)}
        />
        <span className="min-w-20 text-center text-sm tabular-nums" aria-live="polite">
          {current + 1} / {pages}
        </span>
        <Button
          variant="ghost"
          size="sm"
          icon="chevron-right"
          aria-label="Next page"
          disabled={current === pages - 1}
          onClick={() => jump(current + 1)}
        />
      </div>
      <PageJump pages={pages} onJump={jump} />
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          icon="magnify-minus-outline"
          aria-label="Zoom out"
          disabled={zoom <= ZOOMS[0]}
          onClick={() => setZoom((z) => stepZoom(z, -1))}
        />
        <Button
          variant="ghost"
          size="sm"
          aria-label="Fit width"
          className="min-w-16 tabular-nums"
          onClick={() => setZoom(1)}
        >
          {zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          icon="magnify-plus-outline"
          aria-label="Zoom in"
          disabled={zoom >= ZOOMS[ZOOMS.length - 1]}
          onClick={() => setZoom((z) => stepZoom(z, 1))}
        />
      </div>
    </>
  );

  return (
    <ReaderFrame
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      extra={
        <>
          {notes}
          <SearchPanel doc={doc} onJump={jump} />
        </>
      }
      toolbar={toolbar}
    >
      {(full) => (
        <div
          ref={setBox}
          tabIndex={0}
          role="region"
          aria-label="Pages"
          className={`relative overflow-auto bg-zinc-100 outline-none focus-visible:outline-2 focus-visible:outline-accent dark:bg-zinc-900 ${
            full ? 'min-h-0 flex-1' : 'h-[75vh] min-h-80 rounded-lg'
          }`}
        >
          {ready ? (
            <div className="flex w-max min-w-full flex-col" style={{ padding: PADDING, gap: GAP }}>
              {Array.from({ length: pages }, (_, i) => (
                <PdfPage
                  key={i}
                  doc={doc}
                  index={i}
                  width={width}
                  fallbackRatio={ratio}
                  scrollRoot={box}
                  pages={pages}
                />
              ))}
            </div>
          ) : null}
        </div>
      )}
    </ReaderFrame>
  );
}
