import type { Block, Resource, Run } from '@everything/docs';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { ResourceImage } from './ResourceImage';

/** Long documents (big text files) render this many blocks at a time, more as you scroll. */
const CHUNK = 1500;

function Runs({ runs }: { runs: readonly Run[] }) {
  return runs.map((r, i) => {
    let node: ReactNode = r.text;
    if (r.code) {
      node = <code className="rounded bg-zinc-500/10 px-1 font-mono text-[0.9em]">{node}</code>;
    }
    if (r.italic) node = <em>{node}</em>;
    if (r.bold) node = <strong>{node}</strong>;
    return <span key={i}>{node}</span>;
  });
}

const HEADING_CLASS = [
  '',
  'text-[1.75em] font-bold leading-tight mt-[1em] mb-[0.5em]',
  'text-[1.45em] font-bold leading-tight mt-[1em] mb-[0.4em]',
  'text-[1.25em] font-semibold mt-[0.9em] mb-[0.3em]',
  'text-[1.1em] font-semibold mt-[0.8em] mb-[0.3em]',
  'text-[1em] font-semibold mt-[0.8em] mb-[0.2em]',
  'text-[0.95em] font-semibold mt-[0.8em] mb-[0.2em]',
] as const;

type BlockProps = {
  block: Block;
  index: number;
  resources: ReadonlyMap<string, Resource>;
  scrollRoot: Element | null;
  fitImages?: boolean;
};

function BlockItem({ block, index, resources, scrollRoot, fitImages }: BlockProps) {
  const at = { 'data-block': index };
  switch (block.kind) {
    case 'heading': {
      // The page has h1 (tool) and h2 (document title), so document headings start at h3.
      const Tag = `h${Math.min(6, block.level + 2)}` as 'h3';
      return (
        <Tag {...at} className={HEADING_CLASS[block.level]}>
          <Runs runs={block.runs} />
        </Tag>
      );
    }
    case 'paragraph':
      return (
        <p {...at} className="my-[0.6em] [overflow-wrap:anywhere]">
          <Runs runs={block.runs} />
        </p>
      );
    case 'list-item':
      return (
        <div
          {...at}
          className="my-[0.25em] flex gap-[0.5em]"
          style={{ paddingLeft: `${block.depth * 1.5 + 0.5}em` }}
        >
          <span className="shrink-0 tabular-nums">{block.marker}</span>
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <Runs runs={block.runs} />
          </span>
        </div>
      );
    case 'quote':
      return (
        <blockquote {...at} className="my-[0.8em] border-l-4 border-zinc-500/30 pl-[1em] italic">
          <Runs runs={block.runs} />
        </blockquote>
      );
    case 'code':
      return (
        <pre
          {...at}
          className="my-[0.8em] overflow-x-auto rounded-md bg-zinc-500/10 p-[0.8em] font-mono text-[0.85em]"
        >
          {block.text}
        </pre>
      );
    case 'table':
      return (
        <div {...at} className="my-[0.8em] overflow-x-auto">
          <table className="border-collapse text-[0.9em]">
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => {
                    const Cell = block.header && r === 0 ? 'th' : 'td';
                    return (
                      <Cell
                        key={c}
                        className="border border-zinc-500/30 px-[0.6em] py-[0.3em] text-left align-top"
                      >
                        {cell}
                      </Cell>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'image':
      return (
        <figure {...at} className="my-[0.8em]">
          <ResourceImage
            resource={resources.get(block.src)}
            alt={block.alt}
            scrollRoot={scrollRoot}
            fitWidth={fitImages}
          />
        </figure>
      );
    case 'rule':
      return <hr {...at} className="my-[1.2em] border-zinc-500/30" />;
  }
}

type Props = {
  blocks: readonly Block[];
  resources: ReadonlyMap<string, Resource>;
  /** The scroll container, so images load just before they scroll into view. */
  scrollRoot: Element | null;
  /** Render at least up to this block (to restore a reading position). */
  minBlock?: number;
  /** Images fill the width (comic pages). */
  fitImages?: boolean;
};

/**
 * A document's blocks as plain elements (never as HTML). Each element carries `data-block`, its
 * index, so the reading position can be saved and restored. Sizes are in `em`, so the
 * container's font size scales everything.
 */
export function BlockView({ blocks, resources, scrollRoot, minBlock = 0, fitImages }: Props) {
  const [limit, setLimit] = useState(() => minBlock + CHUNK);
  const more = useRef<HTMLDivElement>(null);
  const hasMore = limit < blocks.length;

  useEffect(() => {
    const el = more.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setLimit((l) => l + CHUNK);
      },
      { root: scrollRoot, rootMargin: '1500px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, scrollRoot, limit]);

  return (
    <>
      {blocks.slice(0, limit).map((block, i) => (
        <BlockItem
          key={i}
          block={block}
          index={i}
          resources={resources}
          scrollRoot={scrollRoot}
          fitImages={fitImages}
        />
      ))}
      {hasMore ? <div ref={more} className="h-px" /> : null}
    </>
  );
}
