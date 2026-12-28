import type { DiffLine, DiffRow } from '@everything/calc/text';

type Side = 'left' | 'right';

const cellTone = {
  same: '',
  removed: 'bg-red-50 dark:bg-red-950/40',
  added: 'bg-green-50 dark:bg-green-950/40',
  empty: 'bg-zinc-50 dark:bg-zinc-900/60',
};

const markTone: Record<Side, string> = {
  left: 'rounded-sm bg-red-200 text-red-950 dark:bg-red-800/70 dark:text-red-50',
  right: 'rounded-sm bg-green-200 text-green-950 dark:bg-green-800/70 dark:text-green-50',
};

/** Side-by-side diff: original on the left, changed on the right, changed words marked. */
export function DiffTable({ rows }: { rows: readonly DiffRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
      <table className="w-full table-fixed border-collapse font-mono text-sm">
        <colgroup>
          <col className="w-12" />
          <col />
          <col className="w-12" />
          <col />
        </colgroup>
        <thead className="sr-only">
          <tr>
            <th>Line</th>
            <th>Original</th>
            <th>Line</th>
            <th>Changed</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={i}
              className="border-b border-zinc-100 last:border-b-0 dark:border-zinc-800/70"
            >
              <Cell side="left" line={row.left} tone={tone(row, 'left')} />
              <Cell side="right" line={row.right} tone={tone(row, 'right')} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function tone(row: DiffRow, side: Side): keyof typeof cellTone {
  if (row.kind === 'same') return 'same';
  if (side === 'left') return row.left ? 'removed' : 'empty';
  return row.right ? 'added' : 'empty';
}

function Cell({
  side,
  line,
  tone,
}: {
  side: Side;
  line: DiffLine | null;
  tone: keyof typeof cellTone;
}) {
  const bg = cellTone[tone];
  return (
    <>
      <td
        className={`px-2 py-0.5 text-right align-top text-xs leading-6 text-zinc-400 select-none dark:text-zinc-500 ${bg} ${
          side === 'right' ? 'border-l border-zinc-200 dark:border-zinc-800' : ''
        }`}
      >
        {line?.no ?? ''}
      </td>
      <td className={`px-2 py-0.5 align-top leading-6 break-words whitespace-pre-wrap ${bg}`}>
        {line
          ? line.segments
            ? line.segments.map((s, i) =>
                s.changed ? (
                  <mark key={i} className={markTone[side]}>
                    {s.text}
                  </mark>
                ) : (
                  <span key={i}>{s.text}</span>
                ),
              )
            : line.text || ' '
          : null}
      </td>
    </>
  );
}
