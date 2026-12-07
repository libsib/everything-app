import { useState } from 'react';

import { Button, inputBorder, inputClass } from '../../components/ui';

/** "Go to page" field. */
export function PageJump({ pages, onJump }: { pages: number; onJump: (page: number) => void }) {
  const [value, setValue] = useState('');
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= 1 && n <= pages;
  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onJump(n - 1);
        setValue('');
      }}
    >
      <label className="flex items-center gap-1.5 text-sm whitespace-nowrap text-zinc-600 dark:text-zinc-400">
        Go to
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={pages}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Page"
          className={`${inputClass} ${inputBorder()} w-24 py-1`}
        />
      </label>
      <Button type="submit" variant="secondary" size="sm" disabled={!valid}>
        Go
      </Button>
    </form>
  );
}
