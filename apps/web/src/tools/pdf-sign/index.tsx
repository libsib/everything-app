// Pure subpaths only: pdf-lib (drawing into the PDF) stays in the worker.
import {
  layoutSignature,
  NUDGE_STEP,
  SIZE_OPTIONS,
  SPOT_OPTIONS,
  type Placement,
} from '@everything/pdf/sign/placement';
import { formatSignDate, signatureBounds, type Signature } from '@everything/pdf/sign/signature';
import { useEffect, useState } from 'react';

import { BusyCard, DownloadCard } from '../../components/pdf-preview/JobCards';
import { PdfPasswordPrompt } from '../../components/pdf-preview/PdfPasswordPrompt';
import { renderThumbnails, type PageThumb } from '../../components/pdf-preview/thumbnails';
import { Button, ErrorNote, FileDrop, formatBytes, Segmented, Toggle } from '../../components/ui';
import { baseName, PDF_ACCEPT, plural } from '../../lib/pdfFiles';
import { useWorkerTask } from '../../lib/useWorkerTask';
import { nudged } from './lib/pad';
import { SignaturePad } from './SignaturePad';
import { SignaturePreview } from './SignaturePreview';
import type { SignJob, SignResult } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-sign' });

type Scope = 'page' | 'all';

const SCOPE_OPTIONS = [
  { value: 'page', label: 'This page' },
  { value: 'all', label: 'All pages' },
] as const;

const NUDGES = [
  { icon: 'arrow-left', label: 'Move left', dx: -1, dy: 0 },
  { icon: 'arrow-up', label: 'Move up', dx: 0, dy: -1 },
  { icon: 'arrow-down', label: 'Move down', dx: 0, dy: 1 },
  { icon: 'arrow-right', label: 'Move right', dx: 1, dy: 0 },
] as const;

/** Thumbnail width in px: sharp enough for the preview on most screens. */
const THUMB_WIDTH = 480;

type Doc = { file: File; password?: string; pages: number };

export default function PdfSignTool() {
  const [date] = useState(() => formatSignDate(new Date()));
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [thumbs, setThumbs] = useState<(PageThumb | undefined)[]>([]);
  const [signature, setSignature] = useState<Signature | null>(null);
  const [padOpen, setPadOpen] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [scope, setScope] = useState<Scope>('page');
  const [placement, setPlacement] = useState<Placement>({
    size: 'medium',
    spot: 'bottom-right',
    custom: { x: 0.5, y: 0.5 },
    withDate: false,
  });
  const open = useWorkerTask<SignJob, SignResult>(createWorker);
  const sign = useWorkerTask<SignJob, SignResult>(createWorker);
  const busy = sign.busy;

  // Page thumbnails (pdf.js) for the open document; blank A4 pages if they can't render.
  useEffect(() => {
    if (!doc) return;
    const controller = new AbortController();
    const urls: string[] = [];
    renderThumbnails(doc.file, {
      password: doc.password,
      width: THUMB_WIDTH,
      signal: controller.signal,
      onThumb: (i, thumb) => {
        urls.push(thumb.url);
        setThumbs((prev) => {
          const next = [...prev];
          next[i] = thumb;
          return next;
        });
      },
    }).catch((e: unknown) => console.warn('Page previews unavailable', e));
    return () => {
      controller.abort();
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [doc]);

  const load = async (target: File, password?: string) => {
    setFile(target);
    setDoc(null);
    setThumbs([]);
    setPageIndex(0);
    sign.reset();
    const result = await open.run({ kind: 'inspect', file: target, password });
    if (result?.kind === 'info') setDoc({ file: target, password, pages: result.pages });
  };

  const update = (patch: Partial<Placement>) => {
    sign.reset();
    setPlacement((prev) => ({ ...prev, ...patch }));
  };

  const bounds = signature ? signatureBounds(signature.strokes) : null;
  const thumb = thumbs[pageIndex];

  /** Moves the signature from wherever it is now on the selected page; switches to custom. */
  const nudge = (dx: number, dy: number) => {
    if (!bounds) return;
    const { centre } = layoutSignature(
      thumb ?? { width: 210, height: 297 },
      bounds.height / bounds.width,
      placement,
    );
    update({ spot: 'custom', custom: nudged(centre, dx, dy, NUDGE_STEP) });
  };

  const run = () => {
    if (!doc || !signature) return;
    const pages = scope === 'all' ? Array.from({ length: doc.pages }, (_, i) => i) : [pageIndex];
    void sign.run({
      kind: 'sign',
      file: doc.file,
      password: doc.password,
      options: { signature, placement, pages, date },
    });
  };

  const locked =
    open.status.state === 'done' && open.status.result.kind === 'locked'
      ? open.status.result
      : null;
  const signed =
    sign.status.state === 'done' && sign.status.result.kind === 'signed'
      ? sign.status.result
      : null;

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        files={file ? [file] : []}
        onChange={(files) => {
          const next = files[0];
          if (next) void load(next);
          else {
            open.reset();
            sign.reset();
            setFile(null);
            setDoc(null);
          }
        }}
        accept={PDF_ACCEPT}
        disabled={busy || open.busy}
        label="Drop a PDF to sign"
        hint="PDF files only"
        describe={() => (doc ? plural(doc.pages, 'page') : '')}
      />

      {open.busy ? <BusyCard label="Reading pages…" value={null} /> : null}

      {locked && file ? (
        <PdfPasswordPrompt
          key={String(locked.wrongPassword)}
          fileName={file.name}
          wrongPassword={locked.wrongPassword}
          onSubmit={(pw) => void load(file, pw)}
        />
      ) : null}

      {open.status.state === 'error' ? <ErrorNote>{open.status.message}</ErrorNote> : null}

      {doc ? (
        <>
          {padOpen ? (
            <SignaturePad
              initial={signature}
              onCancel={() => setPadOpen(false)}
              onDone={(next) => {
                sign.reset();
                setSignature(next);
                setPadOpen(false);
              }}
            />
          ) : (
            <div>
              <Button
                icon="draw-pen"
                variant={signature ? 'secondary' : 'primary'}
                disabled={busy}
                onClick={() => setPadOpen(true)}
              >
                {signature ? 'Redraw signature' : 'Draw signature'}
              </Button>
            </div>
          )}

          {signature && bounds && !padOpen ? (
            <>
              <section className="flex flex-col gap-3" aria-label="Pages">
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Sign</span>
                  <Segmented
                    label="Pages to sign"
                    options={SCOPE_OPTIONS}
                    value={scope}
                    onChange={(v) => {
                      sign.reset();
                      setScope(v);
                    }}
                    disabled={busy}
                  />
                </div>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {scope === 'all'
                    ? 'Signs every page in the same spot. Pick a page to preview it.'
                    : 'Pick the page to sign.'}
                </p>
                <PageGrid
                  count={doc.pages}
                  thumbs={thumbs}
                  selected={pageIndex}
                  disabled={busy}
                  onSelect={(i) => {
                    sign.reset();
                    setPageIndex(i);
                  }}
                />
              </section>

              <div className="grid gap-5 md:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <SignaturePreview
                    thumb={thumb}
                    signature={signature}
                    bounds={bounds}
                    placement={placement}
                    date={date}
                    disabled={busy}
                    onPlace={(custom) => update({ spot: 'custom', custom })}
                  />
                  <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
                    Page {pageIndex + 1}. Click or drag on the page to place the signature.
                  </p>
                </div>

                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Position
                    </span>
                    <Segmented
                      label="Position"
                      options={SPOT_OPTIONS}
                      value={placement.spot}
                      onChange={(spot) => update({ spot })}
                      disabled={busy}
                    />
                    <div className="grid grid-cols-4 gap-2">
                      {NUDGES.map((n) => (
                        <Button
                          key={n.icon}
                          variant="secondary"
                          icon={n.icon}
                          aria-label={n.label}
                          title={n.label}
                          disabled={busy}
                          onClick={() => nudge(n.dx, n.dy)}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Size
                    </span>
                    <Segmented
                      label="Size"
                      options={SIZE_OPTIONS}
                      value={placement.size}
                      onChange={(size) => update({ size })}
                      disabled={busy}
                    />
                  </div>

                  <Toggle
                    label="Add today’s date under the signature"
                    hint={date}
                    checked={placement.withDate}
                    onChange={(withDate) => update({ withDate })}
                    disabled={busy}
                  />
                </div>
              </div>

              {busy ? (
                <BusyCard label="Signing…" value={null} onCancel={sign.cancel} />
              ) : (
                <Button block icon="draw-pen" onClick={run}>
                  {scope === 'all'
                    ? `Sign all ${plural(doc.pages, 'page')}`
                    : `Sign page ${pageIndex + 1}`}
                </Button>
              )}
            </>
          ) : null}

          {signed ? (
            <DownloadCard
              title="PDF signed"
              subtitle={formatBytes(signed.blob.size)}
              blob={signed.blob}
              name={`${baseName(doc.file.name)}-signed.pdf`}
            />
          ) : null}
          {sign.status.state === 'error' ? <ErrorNote>{sign.status.message}</ErrorNote> : null}
        </>
      ) : null}
    </div>
  );
}

function PageGrid({
  count,
  thumbs,
  selected,
  disabled,
  onSelect,
}: {
  count: number;
  thumbs: readonly (PageThumb | undefined)[];
  selected: number;
  disabled?: boolean;
  onSelect: (index: number) => void;
}) {
  return (
    <ul className="grid max-h-80 grid-cols-4 gap-2 overflow-y-auto p-1 sm:grid-cols-6 md:grid-cols-8">
      {Array.from({ length: count }, (_, i) => {
        const t = thumbs[i];
        const active = i === selected;
        return (
          <li key={i}>
            <button
              type="button"
              aria-pressed={active}
              aria-label={`Page ${i + 1}`}
              disabled={disabled}
              onClick={() => onSelect(i)}
              className={`flex w-full flex-col items-center gap-1 rounded-lg p-1 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 disabled:opacity-60 ${
                active ? 'bg-indigo-50 dark:bg-indigo-500/15' : ''
              }`}
            >
              <span
                className={`block w-full overflow-hidden border-2 bg-white ${
                  active ? 'border-indigo-500' : 'border-zinc-200 dark:border-zinc-700'
                }`}
                style={{ aspectRatio: t ? `${t.width} / ${t.height}` : '210 / 297' }}
              >
                {t ? <img src={t.url} alt="" className="size-full" draggable={false} /> : null}
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">{i + 1}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
