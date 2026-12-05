import {
  detectTargetKind,
  KIND_LABEL,
  parseTargetBytes,
  TARGET_PRESETS,
  UNIT_OPTIONS,
  type SizeUnit,
} from '@everything/media/compress-target';
import { formatBytes, percentSaved } from '@everything/shared';
import { useState } from 'react';

import { Icon } from '../../components/Icon';
import { HeicNote } from '../../components/image/ImageResults';
import { BusyCard, DownloadCard } from '../../components/pdf-preview/JobCards';
import { PdfPasswordPrompt } from '../../components/pdf-preview/PdfPasswordPrompt';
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
import { useWorkerTask } from '../../lib/useWorkerTask';
import type { TargetJob, TargetResult } from './lib/types';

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
  const imageTask = useWorkerTask<TargetJob, TargetResult, number>(createImageWorker);
  const pdfTask = useWorkerTask<TargetJob, TargetResult, number>(createPdfWorker);

  const kind = file ? detectTargetKind(file.name, file.type) : null;
  const task = kind === 'pdf' ? pdfTask : imageTask;
  const { busy, status } = task;
  const targetBytes = parseTargetBytes(rawValue, unit);
  const invalid = rawValue.trim() !== '' && targetBytes === null;
  const alreadyUnder = !!file && targetBytes !== null && file.size <= targetBytes;
  const supported = kind === 'image' || kind === 'pdf';

  const reset = () => {
    imageTask.reset();
    pdfTask.reset();
  };

  const run = (pw = password) => {
    if (!file || targetBytes === null || !supported) return;
    setPassword(pw);
    void task.run({ file, targetBytes, password: pw });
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
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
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
            <BusyCard
              label={`Compressing ${KIND_LABEL[kind].toLowerCase()}…`}
              value={status.state === 'running' ? status.progress : null}
              onCancel={task.cancel}
            />
          ) : result?.kind !== 'locked' ? (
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

      {result?.kind === 'locked' && file ? (
        <PdfPasswordPrompt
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
