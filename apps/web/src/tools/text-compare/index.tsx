import { compareTexts, type CompareResult } from '@everything/calc/text';
import { useDeferredValue, useMemo, useState } from 'react';

import { Icon } from '../../components/Icon';
import { Button, Card, TextArea, Toggle } from '../../components/ui';
import { DiffTable } from './DiffTable';

/** Rows drawn at once; long diffs show more on demand so the page stays responsive. */
const PAGE = 500;

export default function TextCompareTool() {
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  // Typing stays smooth on long text: the diff re-runs after the inputs render.
  const a = useDeferredValue(left);
  const b = useDeferredValue(right);
  const result = useMemo(
    () => compareTexts(a, b, { ignoreCase, ignoreWhitespace }),
    [a, b, ignoreCase, ignoreWhitespace],
  );
  const rows = useMemo(
    () => (onlyChanges ? result.rows.filter((r) => r.kind !== 'same') : result.rows),
    [result, onlyChanges],
  );

  const empty = !left && !right;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 md:grid-cols-2">
        <Side label="Original" value={left} onChange={setLeft} />
        <Side label="Changed" value={right} onChange={setRight} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon="swap-horizontal"
          disabled={empty}
          onClick={() => {
            setLeft(right);
            setRight(left);
          }}
        >
          Swap sides
        </Button>
        {!empty ? (
          <Button
            variant="ghost"
            size="sm"
            icon="close"
            onClick={() => {
              setLeft('');
              setRight('');
            }}
          >
            Clear both
          </Button>
        ) : null}
      </div>

      <Card>
        <Toggle label="Ignore case" checked={ignoreCase} onChange={setIgnoreCase} />
        <Toggle
          label="Ignore spaces"
          hint="Extra spaces, tabs and blank lines at the end"
          checked={ignoreWhitespace}
          onChange={setIgnoreWhitespace}
        />
      </Card>

      {empty ? (
        <p className="text-zinc-500 dark:text-zinc-400">
          Type or paste text on both sides to compare.
        </p>
      ) : (
        <>
          <Verdict result={result} />
          {result.approximate ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              These texts are very different, so the changes are shown as one big block.
            </p>
          ) : null}
          {!result.identical ? (
            <div className="flex flex-col gap-3">
              <Toggle
                label="Only show differences"
                checked={onlyChanges}
                onChange={setOnlyChanges}
              />
              <DiffTable rows={rows.slice(0, limit)} />
              {rows.length > limit ? (
                <Button variant="secondary" onClick={() => setLimit((n) => n + PAGE)}>
                  Show more ({rows.length - limit} rows left)
                </Button>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function Side({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <TextArea
        label={label}
        value={value}
        onChange={onChange}
        placeholder="Type or paste text"
        spellCheck={false}
        className="min-h-56 font-mono text-sm"
      />
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon="content-paste"
          onClick={() => {
            navigator.clipboard.readText().then(onChange, () => {});
          }}
        >
          Paste
        </Button>
        {value ? (
          <Button variant="ghost" size="sm" icon="close" onClick={() => onChange('')}>
            Clear
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function Verdict({ result }: { result: CompareResult }) {
  const { identical, exact, stats } = result;
  const parts = [
    stats.changed ? `${stats.changed} changed` : '',
    stats.removed ? `${stats.removed} removed` : '',
    stats.added ? `${stats.added} added` : '',
    `${stats.same} same`,
  ].filter(Boolean);
  return (
    <div
      role="status"
      className={`flex items-center gap-3 rounded-lg border p-4 ${
        identical
          ? 'border-green-300 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-950/40 dark:text-green-300'
          : 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300'
      }`}
    >
      <Icon name={identical ? 'check-circle-outline' : 'alert-circle-outline'} size={28} />
      <div className="flex flex-col">
        <strong className="text-lg">
          {identical ? 'Texts are the same' : 'Texts are different'}
        </strong>
        <span className="text-sm text-zinc-600 dark:text-zinc-400">
          {identical
            ? exact
              ? 'Every character matches.'
              : 'They match with the options above, but not character for character.'
            : `Lines: ${parts.join(' · ')}`}
        </span>
      </div>
    </div>
  );
}
