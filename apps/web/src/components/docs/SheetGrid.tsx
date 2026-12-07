import { columnName, type Sheet } from '@everything/docs/sheets';
import { useEffect, useMemo, useState } from 'react';

const ROW_HEIGHT = 28;
const HEADER_HEIGHT = 28;
/** Rows drawn above and below the visible ones. */
const OVERSCAN = 20;

/** Width in px for text of `chars` characters (text-sm, with the cell padding). */
const textWidth = (chars: number) => Math.ceil(chars * 8 + 20);

/** Column widths from the longest text in about 1 000 rows spread over the sheet. */
function columnWidths(sheet: Sheet): number[] {
  const chars = Array.from({ length: sheet.columns }, () => 4);
  const step = Math.max(1, Math.floor(sheet.rows.length / 1000));
  for (let r = 0; r < sheet.rows.length; r += step) {
    sheet.rows[r].forEach((cell, c) => {
      if (cell.length > chars[c]) chars[c] = cell.length;
    });
  }
  return chars.map((n) => Math.min(320, Math.max(72, textWidth(n))));
}

/**
 * A read-only grid with column letters and row numbers (both stay in view while scrolling).
 * Only the rows on screen are rendered, so 20 000-row sheets scroll smoothly. `full` fills the
 * full-screen frame instead of a fixed height.
 */
export function SheetGrid({ sheet, full }: { sheet: Sheet; full?: boolean }) {
  const widths = useMemo(() => columnWidths(sheet), [sheet]);
  const numberWidth = Math.max(48, textWidth(String(sheet.rows.length).length));
  const totalWidth = numberWidth + widths.reduce((a, w) => a + w, 0);
  const [view, setView] = useState({ top: 0, height: 600 });
  const [box, setBox] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!box) return;
    const observer = new ResizeObserver(() =>
      setView({ top: box.scrollTop, height: box.clientHeight }),
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);

  const first = Math.max(0, Math.floor(view.top / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(
    sheet.rows.length,
    Math.ceil((view.top + view.height) / ROW_HEIGHT) + OVERSCAN,
  );
  const cell = 'shrink-0 truncate border-r border-b border-zinc-200 px-2 dark:border-zinc-800';
  const numberCell = `sticky left-0 z-10 bg-zinc-50 text-right text-zinc-500 tabular-nums dark:bg-zinc-900 dark:text-zinc-400 ${cell}`;

  return (
    <div
      ref={setBox}
      onScroll={(e) => {
        const el = e.currentTarget;
        setView({ top: el.scrollTop, height: el.clientHeight });
      }}
      tabIndex={0}
      role="region"
      aria-label="Sheet cells"
      className={`overflow-auto border-zinc-200 bg-white text-sm outline-none focus-visible:outline-2 focus-visible:outline-accent dark:border-zinc-800 dark:bg-zinc-950 ${
        full ? 'min-h-0 flex-1 border-t' : 'h-[70vh] min-h-80 rounded-lg border'
      }`}
    >
      <div style={{ width: totalWidth }}>
        <div
          className="sticky top-0 z-20 flex bg-zinc-50 font-medium text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400"
          style={{ height: HEADER_HEIGHT, lineHeight: `${HEADER_HEIGHT - 1}px` }}
        >
          <div className={`${numberCell} z-30`} style={{ width: numberWidth }} />
          {widths.map((w, c) => (
            <div key={c} className={`${cell} text-center`} style={{ width: w }}>
              {columnName(c)}
            </div>
          ))}
        </div>
        <div className="relative" style={{ height: sheet.rows.length * ROW_HEIGHT }}>
          {sheet.rows.slice(first, last).map((row, i) => {
            const r = first + i;
            return (
              <div
                key={r}
                className="absolute left-0 flex"
                style={{
                  top: r * ROW_HEIGHT,
                  height: ROW_HEIGHT,
                  width: totalWidth,
                  lineHeight: `${ROW_HEIGHT - 1}px`,
                }}
              >
                <div className={numberCell} style={{ width: numberWidth }}>
                  {r + 1}
                </div>
                {row.map((text, c) => (
                  <div
                    key={c}
                    className={cell}
                    style={{ width: widths[c] }}
                    title={text || undefined}
                  >
                    {text}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
