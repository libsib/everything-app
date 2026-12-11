import {
  detectTargetKind,
  KIND_LABEL,
  parseTargetBytes,
  TARGET_PRESETS,
  UNIT_OPTIONS,
  type SizeUnit,
} from '@everything/media/compress-target';
import { RASTER_TARGET_PASSES } from '@everything/pdf/compress/presets';
import { formatBytes, percentSaved } from '@everything/shared';
import { useEffect, useRef, useState } from 'react';

import { Icon } from '../../components/Icon';
import { HeicNote } from '../../components/image/ImageResults';
import { DownloadCard, JobProgress, PasswordPrompt } from '../../components/pdf';
import {
  Button,
  Card,
  Chips,
  ErrorNote,
  FileDrop,
  Note,
  Segmented,
  TextInput,
} from '../../components/ui';
import { isHeicFile } from '../../lib/imageFiles';
import { useWorkerJob, type JobStatus } from '../../lib/useWorkerJob';
import { JobCancelledError, runWorkerJob } from '../../lib/workerJob';
import { renderPdfPages } from '../pdf-compress/lib/flattenPages';
import type { PdfTargetJob, TargetDone, TargetJob, TargetResult } from './lib/types';

const createImageWorker = () =>
  new Worker(new URL('./image.worker.ts', import.meta.url), {
    type: 'module',
    name: 'compress-target-image',
  });
const createPdfWorker = () =>
  new Worker(new URL('./pdf.worker.ts', import.meta.url), {
    type: 'module',
    name: 'compress-target-pdf',
  });

const ACCEPT = 'image/*,.heic,.heif,.pdf,application/pdf,video/*';

/** Chips value of a preset; a typed size that matches none selects no chip. */
const presetKey = (value: string, unit: SizeUnit) => `${value} ${unit}`;

export default function CompressTargetTool() {
  const [file, setFile] = useState<File | null>(null);
  const [rawValue, setRawValue] = useState('500');
  const [unit, setUnit] = useState<SizeUnit>('KB');
  const [password, setPassword] = useState<string | undefined>(undefined);
  const imageTask = useWorkerJob<TargetJob, TargetResult, number>(createImageWorker);
  const [pdfStatus, setPdfStatus] = useState<JobStatus<TargetResult, number>>({ state: 'idle' });
  const pdfAbort = useRef<AbortController | null>(null);

  useEffect(() => () => pdfAbort.current?.abort(), []);

  const kind = file ? detectTargetKind(file.name, file.type) : null;
  const status = kind === 'pdf' ? pdfStatus : imageTask.status;
  const busy = status.state === 'running';
  const targetBytes = parseTargetBytes(rawValue, unit);
  const invalid = rawValue.trim() !== '' && targetBytes === null;
  const alreadyUnder = !!file && targetBytes !== null && file.size <= targetBytes;
  const supported = kind === 'image' || kind === 'pdf';

  const cancelPdf = () => {
    pdfAbort.current?.abort();
    pdfAbort.current = null;
    setPdfStatus({ state: 'idle' });
  };

  const reset = () => {
    imageTask.cancel();
    cancelPdf();
  };

  const runPdf = async (pickedFile: File, target: number, pw?: string) => {
    pdfAbort.current?.abort();
    const controller = new AbortController();
    pdfAbort.current = controller;
    const isCurrent = () => pdfAbort.current === controller;
    setPdfStatus({ state: 'running', progress: null });

    try {
      const first = await runWorkerJob<PdfTargetJob, TargetResult, number>(
        createPdfWorker,
        { kind: 'optimize', file: pickedFile, targetBytes: target, password: pw },
        {
          signal: controller.signal,
          onProgress: (p) => {
            if (isCurrent()) setPdfStatus({ state: 'running', progress: p * 0.5 });
          },
        },
      );
      if (!isCurrent()) return;

      if (first.kind === 'needs-password' || first.hitTarget) {
        pdfAbort.current = null;
        setPdfStatus({ state: 'done', result: first });
        return;
      }

      // If lossless + image passes couldn't hit the target, fall back to flattening pages.
      let best: TargetDone = first;
      for (const [passIdx, pass] of RASTER_TARGET_PASSES.entries()) {
        const base = 0.5 + (passIdx / RASTER_TARGET_PASSES.length) * 0.5;
        const span = 0.5 / RASTER_TARGET_PASSES.length;
        const pages = await renderPdfPages(pickedFile, {
          maxWidth: pass.maxWidth,
          quality: pass.quality,
          password: pw,
          signal: controller.signal,
          onProgress: (p) => {
            if (isCurrent()) setPdfStatus({ state: 'running', progress: base + p * span * 0.85 });
          },
        });
        const transfer = pages.map((p) => p.jpeg.buffer);
        const rasterRes = await runWorkerJob<PdfTargetJob, TargetResult, number>(
          createPdfWorker,
          {
            kind: 'build-raster',
            fileName: pickedFile.name,
            beforeBytes: pickedFile.size,
            targetBytes: target,
            pages,
          },
          { signal: controller.signal, transfer },
        );
        if (!isCurrent()) return;
        if (rasterRes.kind === 'done') {
          if (rasterRes.output && (!best.output || rasterRes.afterBytes < best.afterBytes)) {
            best = rasterRes;
          }
          if (rasterRes.hitTarget) {
            pdfAbort.current = null;
            setPdfStatus({ state: 'done', result: rasterRes });
            return;
          }
        }
      }

      pdfAbort.current = null;
      setPdfStatus({ state: 'done', result: best });
    } catch (e) {
      if (e instanceof JobCancelledError || controller.signal.aborted || !isCurrent()) return;
      pdfAbort.current = null;
      setPdfStatus({
        state: 'error',
        message: e instanceof Error && e.message ? e.message : 'Could not compress this PDF.',
      });
    }
  };

  const run = (pw = password) => {
    if (!file || targetBytes === null || !supported) return;
    setPassword(pw);
    if (kind === 'pdf') {
      void runPdf(file, targetBytes, pw);
    } else {
      void imageTask.run({ file, targetBytes, password: pw });
    }
  };

  const presets = TARGET_PRESETS.map((p) => ({
    value: presetKey(p.value, p.unit),
    label: p.label,
  }));
  const selected = presetKey(rawValue.trim(), unit);

  const result = status.state === 'done' ? status.result : null;
  const done = result?.kind === 'done' ? result : null;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Pick a photo or PDF and set a target file size, e.g. for an upload form’s limit.
      </p>

      <FileDrop
        files={file ? [file] : []}
        onChange={(files) => {
          setFile(files[0] ?? null);
          setPassword(undefined);
          reset();
        }}
        accept={ACCEPT}
        disabled={busy}
        label="Drop a photo or PDF"
        hint="JPEG, PNG, WebP or PDF"
      />

      {file && kind === 'video' ? (
        <Note icon="cellphone">
          Compressing video to a size needs the Everything app for now. It’s coming to the website
          later.
        </Note>
      ) : null}
      {file && !kind ? (
        <ErrorNote>Unsupported file type. Choose a photo or a PDF.</ErrorNote>
      ) : null}
      <HeicNote count={file && kind === 'image' && isHeicFile(file) ? 1 : 0} />

      {file && supported ? (
        <>
          <Card>
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100">
                <Icon name={kind === 'pdf' ? 'file-pdf-box' : 'image-outline'} size={24} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold" title={file.name}>
                  {file.name}
                </p>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {KIND_LABEL[kind]} · {formatBytes(file.size)}
                </p>
              </div>
            </div>
          </Card>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Target size
            </span>
            <Chips
              label="Target size"
              options={presets}
              value={selected}
              onChange={(key) => {
                const p = TARGET_PRESETS.find((t) => presetKey(t.value, t.unit) === key);
                if (!p) return;
                setRawValue(p.value);
                setUnit(p.unit);
                reset();
              }}
              disabled={busy}
            />
          </div>
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <TextInput
                label="Custom size"
                inputMode="decimal"
                value={rawValue}
                onChange={(v) => {
                  setRawValue(v);
                  reset();
                }}
                disabled={busy}
                aria-invalid={invalid}
                error={invalid ? 'Enter a number greater than 0.' : undefined}
              />
            </div>
            <div className={`w-32 ${invalid ? 'mb-7' : ''}`}>
              <Segmented
                label="Unit"
                options={UNIT_OPTIONS}
                value={unit}
                onChange={(u) => {
                  setUnit(u);
                  reset();
                }}
                disabled={busy}
              />
            </div>
          </div>

          {alreadyUnder && targetBytes !== null ? (
            <Note icon="check-circle-outline">
              Already under {formatBytes(targetBytes)} ({formatBytes(file.size)}). No compression
              needed.
            </Note>
          ) : null}

          {busy ? (
            <JobProgress
              label={`Compressing ${KIND_LABEL[kind].toLowerCase()}…`}
              value={status.state === 'running' ? status.progress : null}
              onCancel={kind === 'pdf' ? cancelPdf : imageTask.cancel}
            />
          ) : result?.kind !== 'needs-password' ? (
            <Button
              block
              icon="gauge"
              disabled={targetBytes === null || alreadyUnder}
              onClick={() => run()}
            >
              {targetBytes !== null
                ? `Compress under ${formatBytes(targetBytes)}`
                : 'Compress to size'}
            </Button>
          ) : null}
        </>
      ) : null}

      {result?.kind === 'needs-password' && file ? (
        <PasswordPrompt
          key={String(result.wrongPassword)}
          fileName={file.name}
          wrongPassword={result.wrongPassword}
          onSubmit={(pw) => run(pw)}
        />
      ) : null}

      {done?.output ? (
        <DownloadCard
          title={
            done.hitTarget
              ? `Target hit · ${percentSaved(done.beforeBytes, done.afterBytes)}% smaller`
              : `Closest fit · ${percentSaved(done.beforeBytes, done.afterBytes)}% smaller`
          }
          subtitle={`${formatBytes(done.beforeBytes)} → ${formatBytes(done.afterBytes)} · ${
            done.hitTarget
              ? `Under ${formatBytes(done.targetBytes)}`
              : `Above ${formatBytes(done.targetBytes)} target`
          }`}
          blob={done.output.blob}
          name={done.output.name}
        >
          {done.note ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{done.note}</p>
          ) : null}
        </DownloadCard>
      ) : null}
      {done && !done.output ? (
        <Card aria-live="polite">
          <h3 className="font-semibold">Could not reach {formatBytes(done.targetBytes)}</h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {done.note ?? `Could not make this file smaller than ${formatBytes(done.beforeBytes)}.`}
          </p>
        </Card>
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
