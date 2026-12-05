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

import {
  closePreview,
  DownloadCard,
  JobProgress,
  openPreview,
  PageGrid,
  pageSize,
  PasswordPrompt,
  renderThumbnail,
  type PdfPreviewDoc,
} from '../../components/pdf';
import { Button, ErrorNote, FileDrop, formatBytes, Segmented, Toggle } from '../../components/ui';
import { baseName, PDF_ACCEPT, plural } from '../../lib/pdfFiles';
import { useWorkerJob } from '../../lib/useWorkerJob';
import { nudged } from './lib/pad';
import { SignaturePad } from './SignaturePad';
import { SignaturePreview, type PageImage } from './SignaturePreview';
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

/** Width of the large page preview in CSS px (its box is `max-w-sm`). */
const PREVIEW_WIDTH = 384;

type Doc = { file: File; password?: string; pages: number };

/**
 * The open document in pdf.js, for page images. `null` while it opens, or if pdf.js can't
 * read it (the tool still works, with blank A4 pages). Closed when `doc` changes.
 */
function usePreviewDoc(doc: Doc | null): PdfPreviewDoc | null {
  const [opened, setOpened] = useState<{ for: Doc; preview: PdfPreviewDoc } | null>(null);
  useEffect(() => {
    if (!doc) return;
    let active = true;
    openPreview(doc.file, doc.password).then(
      (preview) => {
        if (active) setOpened({ for: doc, preview });
        else closePreview(preview);
      },
      (e: unknown) => console.warn('Page previews unavailable', e),
    );
    return () => {
      active = false;
    };
  }, [doc]);
  const preview = opened?.for === doc ? opened.preview : null;
  useEffect(() => (preview ? () => closePreview(preview) : undefined), [preview]);
  return preview;
}

/** Size and image of page `index`, rendered (and cached) by the shared pdf.js renderer. */
function usePageImage(preview: PdfPreviewDoc | null, index: number): PageImage | undefined {
  const [image, setImage] = useState<{
    preview: PdfPreviewDoc;
    index: number;
    page: PageImage;
  } | null>(null);
  useEffect(() => {
    if (!preview) return;
    const controller = new AbortController();
    void (async () => {
      const size = await pageSize(preview, index);
      if (controller.signal.aborted) return;
      setImage({ preview, index, page: size });
      const url = await renderThumbnail(preview, index, controller.signal, PREVIEW_WIDTH);
      if (!controller.signal.aborted) setImage({ preview, index, page: { ...size, url } });
    })().catch((e: unknown) => {
      if (!controller.signal.aborted) console.warn('Page preview unavailable', e);
    });
    return () => controller.abort();
  }, [preview, index]);
  return image?.preview === preview && image.index === index ? image.page : undefined;
}

export default function PdfSignTool() {
  const [date] = useState(() => formatSignDate(new Date()));
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<Doc | null>(null);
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
  const open = useWorkerJob<SignJob, SignResult>(createWorker);
  const sign = useWorkerJob<SignJob, SignResult>(createWorker);
  const busy = sign.busy;
  // Page images (pdf.js) for the open document; blank A4 pages if they can't render.
  const preview = usePreviewDoc(doc);

  const load = async (target: File, password?: string) => {
    setFile(target);
    setDoc(null);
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
  const thumb = usePageImage(preview, pageIndex);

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
    open.status.state === 'done' && open.status.result.kind === 'needs-password'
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

      {open.busy ? <JobProgress label="Reading pages…" value={null} /> : null}

      {locked && file ? (
        <PasswordPrompt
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
                <div className="max-h-96 overflow-y-auto p-1">
                  <PageGrid
                    doc={preview}
                    count={doc.pages}
                    isSelected={(i) => i === pageIndex}
                    disabled={busy}
                    onActivate={(i) => {
                      sign.reset();
                      setPageIndex(i);
                    }}
                  />
                </div>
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
                <JobProgress label="Signing…" value={null} onCancel={sign.cancel} />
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
