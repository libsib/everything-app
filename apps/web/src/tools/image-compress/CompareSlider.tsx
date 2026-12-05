import { useState } from 'react';

import { BlobImage } from '../../components/pdf';

type Props = {
  before: Blob;
  after: Blob;
  beforeLabel: string;
  afterLabel: string;
};

/**
 * Before/after comparison: both images in the same box, the "after" one revealed from the
 * divider to the right edge. The range input moves the divider (keyboard accessible).
 */
export function CompareSlider({ before, after, beforeLabel, afterLabel }: Props) {
  const [pos, setPos] = useState(50);
  const img = 'absolute inset-0 size-full object-contain';
  return (
    <div className="flex flex-col gap-2">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900">
        <BlobImage blob={before} alt="Original" className={img} />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${pos}%)` }}>
          <BlobImage blob={after} alt="Compressed" className={img} />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
          style={{ left: `calc(${pos}% - 1px)` }}
        />
        <span className="pointer-events-none absolute top-2 left-2 rounded bg-zinc-900/75 px-2 py-0.5 text-xs font-medium text-white">
          {beforeLabel}
        </span>
        <span className="pointer-events-none absolute top-2 right-2 rounded bg-zinc-900/75 px-2 py-0.5 text-xs font-medium text-white">
          {afterLabel}
        </span>
      </div>
      <input
        type="range"
        aria-label="Compare before and after"
        min={0}
        max={100}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        className="w-full accent-accent"
      />
    </div>
  );
}
