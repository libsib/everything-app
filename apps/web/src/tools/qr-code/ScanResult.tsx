import { barcodeLabel, parseScan, type ScanHit } from '@everything/qr';
import type { ReactNode } from 'react';

import { Icon } from '../../components/Icon';
import { buttonClass, Card, CopyButton } from '../../components/ui';

const linkButton = buttonClass('primary');

/** A decoded code: what it is, its fields (each copyable), the raw text and its action. */
export function ScanResult({ hit, children }: { hit: ScanHit; children?: ReactNode }) {
  const parsed = parseScan(hit.data);
  const { action } = parsed;
  return (
    <Card aria-live="polite">
      <div className="flex items-center gap-3">
        <h3 className="flex-1 text-lg font-bold">{parsed.title}</h3>
        <span className="rounded-md border border-zinc-200 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
          {barcodeLabel(hit.type)}
        </span>
      </div>

      {parsed.fields.length > 0 ? (
        <dl className="flex flex-col gap-2">
          {parsed.fields.map((f) => (
            <div
              key={f.label}
              className="flex items-center gap-3 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-900"
            >
              <div className="min-w-0 flex-1">
                <dt className="text-sm text-zinc-500 dark:text-zinc-400">{f.label}</dt>
                <dd className="break-words whitespace-pre-wrap">{f.value}</dd>
              </div>
              <CopyButton text={f.value} variant="ghost" />
            </div>
          ))}
        </dl>
      ) : null}

      {parsed.kind !== 'url' ? (
        <div className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-900">
          {parsed.fields.length ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Raw text</p>
          ) : null}
          <p className="max-h-48 overflow-auto font-mono text-sm break-all whitespace-pre-wrap">
            {hit.data}
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {action ? (
          <a
            className={linkButton}
            href={action.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            onClick={(e) => {
              if (
                action.confirm &&
                !window.confirm(`Open this link?\n\n${action.url}\n\nThis link is not secure.`)
              ) {
                e.preventDefault();
              }
            }}
          >
            <Icon name="open-in-new" size={20} />
            {action.label}
          </a>
        ) : null}
        <CopyButton text={hit.data} size="md" label="Copy text" />
        {children}
      </div>
    </Card>
  );
}
