/**
 * Text compare: are two texts the same, and if not, which lines changed?
 *
 * Lines are diffed with Myers' O(ND) algorithm (the one `git diff` uses), after trimming the
 * common prefix and suffix. Lines that were replaced are paired up side by side and diffed
 * again word by word, so the UI can highlight just the words that changed.
 */

export type CompareOptions = {
  /** Treat upper and lower case as equal. */
  ignoreCase?: boolean;
  /** Ignore leading/trailing whitespace and treat runs of spaces/tabs as one. */
  ignoreWhitespace?: boolean;
};

/** A piece of a changed line; `changed` marks the words that differ from the other side. */
export type Segment = { text: string; changed: boolean };

export type DiffLine = {
  /** 1-based line number in its own text. */
  no: number;
  text: string;
  /** Word-level pieces, only on `change` rows. */
  segments?: Segment[];
};

export type DiffRow =
  | { kind: 'same'; left: DiffLine; right: DiffLine }
  | { kind: 'change'; left: DiffLine; right: DiffLine }
  | { kind: 'removed'; left: DiffLine; right: null }
  | { kind: 'added'; left: null; right: DiffLine };

export type CompareResult = {
  /** Equal under the chosen options. */
  identical: boolean;
  /** Byte-for-byte equal (line endings normalised). */
  exact: boolean;
  rows: DiffRow[];
  stats: { same: number; changed: number; removed: number; added: number };
  /** The diff gave up on finding the minimal edit (very different, very long texts). */
  approximate: boolean;
};

type Op = { kind: 'equal' | 'delete' | 'insert'; a: number; b: number };

/** Edit distance after which a diff stops searching and marks the rest as replaced. */
const MAX_LINE_EDITS = 2000;
const MAX_WORD_EDITS = 200;

export function splitLines(text: string): string[] {
  if (text === '') return [];
  return text.replace(/\r\n?/g, '\n').split('\n');
}

function lineKey(line: string, options: CompareOptions): string {
  let key = line;
  if (options.ignoreWhitespace) key = key.replace(/[ \t\f\v\u00a0]+/g, ' ').trim();
  if (options.ignoreCase) key = key.toLowerCase();
  return key;
}

/**
 * Myers diff over two key arrays. Returns equal/delete/insert ops in order.
 * `maxEdits` bounds time and memory; past it the unmatched middle becomes delete + insert.
 */
function myers(
  a: readonly string[],
  b: readonly string[],
  maxEdits: number,
): {
  ops: Op[];
  approximate: boolean;
} {
  const ops: Op[] = [];
  let start = 0;
  let endA = a.length;
  let endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const tail: Op[] = [];
  for (let i = 0; i < a.length - endA; i++) {
    tail.push({ kind: 'equal', a: endA + i, b: endB + i });
  }
  for (let i = 0; i < start; i++) ops.push({ kind: 'equal', a: i, b: i });

  const n = endA - start;
  const m = endB - start;
  const replaceAll = () => {
    for (let i = 0; i < n; i++) ops.push({ kind: 'delete', a: start + i, b: -1 });
    for (let j = 0; j < m; j++) ops.push({ kind: 'insert', a: -1, b: start + j });
  };

  if (n === 0 || m === 0) {
    replaceAll();
    return { ops: ops.concat(tail), approximate: false };
  }

  const max = Math.min(n + m, maxEdits);
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  // trace[d] is V after step d, restricted to diagonals -d..d (2d+1 entries).
  const trace: Int32Array[] = [];
  let found = -1;
  for (let d = 0; d <= max && found < 0; d++) {
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d || (k !== d && v[offset + k - 1]! < v[offset + k + 1]!)
          ? v[offset + k + 1]!
          : v[offset + k - 1]! + 1;
      let y = x - k;
      while (x < n && y < m && a[start + x] === b[start + y]) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        found = d;
        break;
      }
    }
    trace.push(v.slice(offset - d, offset + d + 1));
  }

  if (found < 0) {
    replaceAll();
    return { ops: ops.concat(tail), approximate: true };
  }

  // Walk the trace backwards to recover the path.
  const middle: Op[] = [];
  let x = n;
  let y = m;
  for (let d = found; d > 0; d--) {
    const prev = trace[d - 1]!;
    const at = (k: number) => prev[k + (d - 1)]!;
    const k = x - y;
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
    const prevX = at(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      x--;
      y--;
      middle.push({ kind: 'equal', a: start + x, b: start + y });
    }
    if (x === prevX) {
      y--;
      middle.push({ kind: 'insert', a: -1, b: start + y });
    } else {
      x--;
      middle.push({ kind: 'delete', a: start + x, b: -1 });
    }
  }
  while (x > 0 && y > 0) {
    x--;
    y--;
    middle.push({ kind: 'equal', a: start + x, b: start + y });
  }
  middle.reverse();
  return { ops: ops.concat(middle, tail), approximate: false };
}

/** Words, runs of whitespace and single punctuation marks. */
function tokenize(line: string): string[] {
  return line.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? [];
}

function tokenKey(token: string, options: CompareOptions): string {
  if (options.ignoreWhitespace && /^\s+$/.test(token)) return ' ';
  return options.ignoreCase ? token.toLowerCase() : token;
}

function pushSegment(out: Segment[], text: string, changed: boolean) {
  const last = out[out.length - 1];
  if (last && last.changed === changed) last.text += text;
  else out.push({ text, changed });
}

/** Word-level highlight of a replaced line pair. */
export function diffWords(
  left: string,
  right: string,
  options: CompareOptions = {},
): { left: Segment[]; right: Segment[] } {
  const a = tokenize(left);
  const b = tokenize(right);
  const { ops } = myers(
    a.map((t) => tokenKey(t, options)),
    b.map((t) => tokenKey(t, options)),
    MAX_WORD_EDITS,
  );
  const l: Segment[] = [];
  const r: Segment[] = [];
  for (const op of ops) {
    if (op.kind === 'equal') {
      pushSegment(l, a[op.a]!, false);
      pushSegment(r, b[op.b]!, false);
    } else if (op.kind === 'delete') {
      pushSegment(l, a[op.a]!, true);
    } else {
      pushSegment(r, b[op.b]!, true);
    }
  }
  return { left: l, right: r };
}

export function compareTexts(
  leftText: string,
  rightText: string,
  options: CompareOptions = {},
): CompareResult {
  const left = splitLines(leftText);
  const right = splitLines(rightText);
  if (options.ignoreWhitespace) {
    // Trailing blank lines (a final newline on one side) are whitespace too.
    while (left.length && left[left.length - 1]!.trim() === '') left.pop();
    while (right.length && right[right.length - 1]!.trim() === '') right.pop();
  }
  const { ops, approximate } = myers(
    left.map((l) => lineKey(l, options)),
    right.map((l) => lineKey(l, options)),
    MAX_LINE_EDITS,
  );

  const rows: DiffRow[] = [];
  const stats = { same: 0, changed: 0, removed: 0, added: 0 };
  let deleted: number[] = [];
  let inserted: number[] = [];

  // A run of deletes + inserts is a replaced block: pair lines up as changes,
  // the leftovers are plain removals or additions.
  const flush = () => {
    const pairs = Math.min(deleted.length, inserted.length);
    for (let i = 0; i < pairs; i++) {
      const a = deleted[i]!;
      const b = inserted[i]!;
      const words = diffWords(left[a]!, right[b]!, options);
      rows.push({
        kind: 'change',
        left: { no: a + 1, text: left[a]!, segments: words.left },
        right: { no: b + 1, text: right[b]!, segments: words.right },
      });
      stats.changed++;
    }
    for (const a of deleted.slice(pairs)) {
      rows.push({ kind: 'removed', left: { no: a + 1, text: left[a]! }, right: null });
      stats.removed++;
    }
    for (const b of inserted.slice(pairs)) {
      rows.push({ kind: 'added', left: null, right: { no: b + 1, text: right[b]! } });
      stats.added++;
    }
    deleted = [];
    inserted = [];
  };

  for (const op of ops) {
    if (op.kind === 'delete') deleted.push(op.a);
    else if (op.kind === 'insert') inserted.push(op.b);
    else {
      flush();
      rows.push({
        kind: 'same',
        left: { no: op.a + 1, text: left[op.a]! },
        right: { no: op.b + 1, text: right[op.b]! },
      });
      stats.same++;
    }
  }
  flush();

  const exact = leftText.replace(/\r\n?/g, '\n') === rightText.replace(/\r\n?/g, '\n');
  return {
    identical: stats.changed + stats.removed + stats.added === 0,
    exact,
    rows,
    stats,
    approximate,
  };
}
