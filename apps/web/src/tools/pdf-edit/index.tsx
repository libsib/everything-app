// Pure subpaths only on the page: pdf-lib (drawing, redaction) stays in the worker.
import {
  addAnnotation,
  annotationLabel,
  canUndo,
  createAnnotation,
  emptyHistory,
  onPage,
  placementRect,
  REDACT_NOTE,
  redactedPages,
  removeAnnotation,
  renderWidthAt,
  TEXT_COLOR_OPTIONS,
  TEXT_SIZE_OPTIONS,
  TOOL_OPTIONS,
  undo,
  updateAnnotation,
  WHITEOUT_NOTE,
  type EditHistory,
  type EditTool,
  type TextColor,
} from '@everything/pdf/edit/annotations';
import type { Point, Rect } from '@everything/pdf/placement';
import { useEffect, useRef, useState } from 'react';

import {
  closePreview,
  DownloadCard,
  JobProgress,
  LargePdfNote,
  openPreview,
  PageGrid,
  pageSize,
  PasswordPrompt,
  renderPageImage,
  usePageImage,
  usePreviewDoc,
} from '../../components/pdf';
import {
  Button,
  Chips,
  ErrorNote,
  FileDrop,
  formatBytes,
  Note,
  Segmented,
  TextArea,
} from '../../components/ui';
import { fitLongEdge } from '../../lib/canvasJpeg';
import { decodeImage, encodeBitmap } from '../../lib/imageCodec';
import { baseName, PDF_ACCEPT, plural } from '../../lib/pdfFiles';
import { useWorkerJob } from '../../lib/useWorkerJob';
import { JobCancelledError, runWorkerJob } from '../../lib/workerJob';
import { EditCanvas } from './EditCanvas';
import { burnRedactions } from './lib/burn';
import type { EditJob, EditResult } from './lib/jobs';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-edit' });

/** Width of the page editor in CSS px (its box is `max-w-2xl`). */
const PREVIEW_WIDTH = 672;
/** Added images are kept at most this big (long edge, px). */
const IMAGE_MAX_EDGE = 1600;

type Doc = { file: File; password?: string; pages: number };
type AddedImage = { bytes: Uint8Array; url: string; aspect: number; name: string };
type Save =
  | { state: 'idle' }
  | { state: 'running'; label: string; progress: number | null }
  | { state: 'done'; blob: Blob; replaced: number; redacted: number[] }
  | { state: 'error'; message: string };

const SIZE_CHOICES = TEXT_SIZE_OPTIONS.map((o) => ({ value: String(o.value), label: o.label }));

/** Reads a picked image as PNG (keeps transparency, e.g. stamps) or JPEG, shrunk to fit. */
async function readImage(file: File): Promise<Omit<AddedImage, 'url'>> {
  const bitmap = await decodeImage(file, file.name);
  try {
    const size = fitLongEdge(bitmap.width, bitmap.height, IMAGE_MAX_EDGE);
    const format = file.type === 'image/jpeg' ? 'jpeg' : 'png';
    const blob = await encodeBitmap(bitmap, size.width, size.height, format, 0.9);
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      aspect: size.height / size.width,
      name: file.name,
    };
  } finally {
    bitmap.close();
  }
}

let imageSeq = 0;

export default function PdfEditTool() {
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [tool, setTool] = useState<EditTool>('text');
  const [text, setText] = useState('');
  const [textSize, setTextSize] = useState('12');
  const [textColor, setTextColor] = useState<TextColor>('black');
  const [images, setImages] = useState<ReadonlyMap<string, AddedImage>>(new Map());
  const [imageId, setImageId] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [history, setHistory] = useState<EditHistory>(emptyHistory);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [save, setSave] = useState<Save>({ state: 'idle' });
  const saveAbort = useRef<AbortController | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const imageUrlsMade = useRef(new Set<string>());

  const open = useWorkerJob<EditJob, EditResult>(createWorker);
  const preview = usePreviewDoc(doc);
  const page = usePageImage(preview, pageIndex, PREVIEW_WIDTH);
  const busy = save.state === 'running';
  const annotations = history.present;

  // On leave: cancel a running save and free the added images' URLs.
  useEffect(() => {
    const urls = imageUrlsMade.current;
    return () => {
      saveAbort.current?.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const imageUrls = new Map([...images].map(([id, img]) => [id, img.url]));
  const redacted = redactedPages(annotations);

  const changed = (next: EditHistory) => {
    setHistory(next);
    if (save.state !== 'running') setSave({ state: 'idle' });
  };

  const load = async (target: File, password?: string) => {
    setFile(target);
    setDoc(null);
    setPageIndex(0);
    setHistory(emptyHistory());
    setSelectedId(null);
    setSave({ state: 'idle' });
    const result = await open.run({ kind: 'inspect', file: target, password });
    if (result?.kind === 'info') setDoc({ file: target, password, pages: result.pages });
  };

  const onPickImage = async (picked: File | undefined) => {
    setImageError(null);
    if (!picked) return;
    try {
      const img = await readImage(picked);
      const id = `img${++imageSeq}`;
      const url = URL.createObjectURL(new Blob([img.bytes as Uint8Array<ArrayBuffer>]));
      imageUrlsMade.current.add(url);
      setImages((prev) => new Map(prev).set(id, { ...img, url }));
      setImageId(id);
      setHint('Now click the page (or drag a box) to place the image.');
    } catch (e) {
      setImageError(e instanceof Error ? e.message : 'Could not read this image.');
    }
  };

  const place = (start: Point, end: Point) => {
    const size = page ?? { width: 595.28, height: 841.89 };
    const img = imageId ? images.get(imageId) : undefined;
    const rect = placementRect({
      tool,
      start,
      end,
      page: size,
      text: { text, size: Number(textSize) },
      imageAspect: img?.aspect,
    });
    if (!rect) {
      setHint(
        tool === 'text' ? 'Type the text first, then click the page.' : 'Pick an image first.',
      );
      return;
    }
    setHint(null);
    const a = createAnnotation(tool, pageIndex, rect, {
      text,
      size: Number(textSize),
      color: textColor,
      imageId: imageId ?? undefined,
      imageAspect: img?.aspect,
    });
    changed(addAnnotation(history, a));
    setSelectedId(a.id);
  };

  const move = (id: string, rect: Rect) => changed(updateAnnotation(history, id, { rect }));
  const remove = (id: string) => {
    changed(removeAnnotation(history, id));
    if (selectedId === id) setSelectedId(null);
  };

  const runSave = async () => {
    if (!doc || annotations.length === 0) return;
    saveAbort.current?.abort();
    const controller = new AbortController();
    saveAbort.current = controller;
    const { signal } = controller;
    const step = (job: EditJob) => runWorkerJob<EditJob, EditResult>(createWorker, job, { signal });
    try {
      setSave({ state: 'running', label: 'Applying edits…', progress: null });
      const used = new Set(annotations.flatMap((a) => (a.kind === 'image' ? [a.imageId] : [])));
      const bytes = Object.fromEntries(
        [...images].filter(([id]) => used.has(id)).map(([id, img]) => [id, img.bytes]),
      );
      const first = await step({
        kind: 'edit',
        file: doc.file,
        password: doc.password,
        annotations,
        images: bytes,
      });
      if (first.kind === 'edited') {
        setSave({ state: 'done', blob: first.blob, replaced: first.replaced, redacted: [] });
        return;
      }
      if (first.kind !== 'stage') throw new Error('Could not open this PDF.');

      // Render each redacted page (with the boxes) and burn the boxes into the pixels too.
      const rendered = await openPreview(new Blob([first.pdf as Uint8Array<ArrayBuffer>]));
      const pages: [number, Uint8Array][] = [];
      try {
        for (const [k, i] of first.redacted.entries()) {
          setSave({
            state: 'running',
            label: `Redacting page ${i + 1}…`,
            progress: k / first.redacted.length,
          });
          const { width } = await pageSize(rendered, i);
          const jpeg = await renderPageImage(rendered, i, {
            maxWidth: renderWidthAt(width),
            mime: 'image/jpeg',
            quality: 0.9,
            signal,
            overlay: (ctx, w, h) => burnRedactions(ctx, annotations, i, w, h),
          });
          pages.push([i, new Uint8Array(await jpeg.arrayBuffer())]);
        }
      } finally {
        closePreview(rendered);
      }
      setSave({ state: 'running', label: 'Saving…', progress: null });
      const final = await step({ kind: 'redact', pdf: first.pdf, pages });
      if (final.kind !== 'redacted') throw new Error('Could not redact this PDF.');
      setSave({
        state: 'done',
        blob: final.blob,
        replaced: first.replaced,
        redacted: first.redacted,
      });
    } catch (e) {
      if (e instanceof JobCancelledError || signal.aborted) {
        setSave({ state: 'idle' });
        return;
      }
      setSave({
        state: 'error',
        message: e instanceof Error ? e.message : 'Something went wrong.',
      });
    }
  };

  const locked =
    open.status.state === 'done' && open.status.result.kind === 'needs-password'
      ? open.status.result
      : null;
  const pageAnnotations = onPage(annotations, pageIndex);

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        files={file ? [file] : []}
        onChange={(files) => {
          const next = files[0];
          if (next) void load(next);
          else {
            open.reset();
            setFile(null);
            setDoc(null);
            setHistory(emptyHistory());
            setSave({ state: 'idle' });
          }
        }}
        accept={PDF_ACCEPT}
        disabled={busy || open.busy}
        label="Drop a PDF to edit"
        hint="PDF files only"
        describe={() => (doc ? plural(doc.pages, 'page') : '')}
      />
      {file ? <LargePdfNote bytes={file.size} /> : null}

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
          <div className="flex flex-col gap-3">
            <Chips
              label="Tool"
              options={TOOL_OPTIONS}
              value={tool}
              onChange={(next) => {
                setTool(next);
                setHint(null);
              }}
              disabled={busy}
            />

            {tool === 'text' ? (
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <TextArea
                  label="Text"
                  value={text}
                  onChange={setText}
                  rows={2}
                  className="min-h-0"
                  placeholder="Type, then click the page to place it"
                />
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Size (pt)
                    </span>
                    <Segmented
                      label="Text size"
                      options={SIZE_CHOICES}
                      value={textSize}
                      onChange={setTextSize}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Colour
                    </span>
                    <Segmented
                      label="Text colour"
                      options={TEXT_COLOR_OPTIONS}
                      value={textColor}
                      onChange={setTextColor}
                    />
                  </div>
                </div>
              </div>
            ) : null}

            {tool === 'image' ? (
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="secondary"
                  icon="image-plus-outline"
                  onClick={() => imageInput.current?.click()}
                  disabled={busy}
                >
                  {imageId ? 'Pick another image' : 'Pick an image'}
                </Button>
                {imageId && images.get(imageId) ? (
                  <span className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                    <img
                      src={images.get(imageId)!.url}
                      alt=""
                      className="h-10 max-w-20 rounded border border-zinc-200 object-contain dark:border-zinc-800"
                    />
                    {images.get(imageId)!.name}
                  </span>
                ) : null}
                <input
                  ref={imageInput}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void onPickImage(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            ) : null}
            {imageError ? <ErrorNote>{imageError}</ErrorNote> : null}

            {tool === 'highlight' ? (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Drag over the text to highlight it.
              </p>
            ) : null}
            {tool === 'whiteout' ? <Note tone="warning">{WHITEOUT_NOTE}</Note> : null}
            {tool === 'redact' ? (
              <Note tone="warning" icon="shield-lock-outline">
                Drag over what to remove. {REDACT_NOTE}
              </Note>
            ) : null}
          </div>

          <div className="grid gap-5 lg:grid-cols-[11rem_1fr]">
            <div className="max-h-48 overflow-y-auto p-1 lg:max-h-[42rem]">
              <PageGrid
                doc={preview}
                count={doc.pages}
                isSelected={(i) => i === pageIndex}
                badgeAt={(i) => {
                  const n = onPage(annotations, i).length;
                  return n ? String(n) : undefined;
                }}
                disabled={busy}
                onActivate={(i) => {
                  setPageIndex(i);
                  setSelectedId(null);
                }}
              />
            </div>

            <div className="flex max-w-2xl flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  icon="arrow-left"
                  aria-label="Previous page"
                  disabled={pageIndex === 0}
                  onClick={() => setPageIndex((i) => i - 1)}
                />
                <span className="text-sm text-zinc-600 tabular-nums dark:text-zinc-400">
                  Page {pageIndex + 1} of {doc.pages}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  icon="arrow-right"
                  aria-label="Next page"
                  disabled={pageIndex >= doc.pages - 1}
                  onClick={() => setPageIndex((i) => i + 1)}
                />
              </div>
              <EditCanvas
                page={page}
                pageNumber={pageIndex + 1}
                annotations={pageAnnotations}
                imageUrls={imageUrls}
                tool={tool}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onPlace={place}
                onMove={move}
                onRemove={remove}
                onUndo={() => changed(undo(history))}
                disabled={busy}
              />
              <p className="text-xs text-zinc-500 dark:text-zinc-400" aria-live="polite">
                {hint ??
                  'Click or drag on the page to add. Drag an edit to move it. With the page focused: arrows move, Delete removes, Ctrl+Z undoes.'}
              </p>
            </div>
          </div>

          <section className="flex flex-col gap-2" aria-label="Edits">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                Edits{annotations.length ? ` (${annotations.length})` : ''}
              </h2>
              <Button
                variant="secondary"
                size="sm"
                icon="undo"
                disabled={!canUndo(history) || busy}
                onClick={() => changed(undo(history))}
              >
                Undo
              </Button>
            </div>
            {annotations.length === 0 ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">No edits yet.</p>
            ) : (
              <ul className="flex max-h-60 flex-col divide-y divide-zinc-200 overflow-auto rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {annotations.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 px-3 py-1.5">
                    <button
                      type="button"
                      className={`min-w-0 flex-1 truncate text-left text-sm ${a.id === selectedId ? 'font-semibold' : ''}`}
                      onClick={() => {
                        setPageIndex(a.page);
                        setSelectedId(a.id);
                      }}
                    >
                      {annotationLabel(a)}
                      <span className="ml-2 text-xs text-zinc-500 dark:text-zinc-400">
                        page {a.page + 1}
                      </span>
                    </button>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="delete-outline"
                      aria-label={`Remove ${annotationLabel(a)} on page ${a.page + 1}`}
                      disabled={busy}
                      onClick={() => remove(a.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {redacted.length ? (
            <Note tone="warning" icon="shield-lock-outline">
              {plural(redacted.length, 'page')} with redactions (
              {redacted.map((i) => i + 1).join(', ')}) will be saved as images. {REDACT_NOTE}
            </Note>
          ) : null}

          {save.state === 'running' ? (
            <JobProgress
              label={save.label}
              value={save.progress}
              onCancel={() => saveAbort.current?.abort()}
            />
          ) : (
            <Button
              block
              icon="content-save-outline"
              disabled={annotations.length === 0}
              onClick={() => void runSave()}
            >
              Save edited PDF
            </Button>
          )}

          {save.state === 'done' ? (
            <DownloadCard
              title="PDF edited"
              subtitle={formatBytes(save.blob.size)}
              blob={save.blob}
              name={`${baseName(doc.file.name)}-edited.pdf`}
            >
              {save.redacted.length ? (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  Redacted {plural(save.redacted.length, 'page')}: the covered content was removed
                  and {save.redacted.length === 1 ? 'that page is' : 'those pages are'} now an
                  image.
                </p>
              ) : null}
              {save.replaced > 0 ? (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {plural(save.replaced, 'character')} the PDF font can’t draw became “?”.
                </p>
              ) : null}
            </DownloadCard>
          ) : null}
          {save.state === 'error' ? <ErrorNote>{save.message}</ErrorNote> : null}
        </>
      ) : null}
    </div>
  );
}
