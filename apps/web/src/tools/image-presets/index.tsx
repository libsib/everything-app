import {
  DIMENSION_PRESETS,
  KB_TARGET_OPTIONS,
  MODE_OPTIONS,
  type DimensionPresetId,
  type KbTargetOption,
  type PresetMode,
} from '@everything/media/image/presets';
import { useState } from 'react';

import { HeicNote, ImageResults } from '../../components/image/ImageResults';
import { BusyCard } from '../../components/pdf-preview/JobCards';
import {
  Button,
  Chips,
  ErrorNote,
  FileDrop,
  Note,
  Segmented,
  TextInput,
} from '../../components/ui';
import { IMAGE_ACCEPT, isHeicFile, plural } from '../../lib/imageFiles';
import { useWorkerTask } from '../../lib/useWorkerTask';
import { presetsSummary, targetKbFor } from './lib/summary';
import type { PresetsJob, PresetsResult } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'image-presets' });

const PRESET_CHIPS = DIMENSION_PRESETS.map((p) => ({
  value: p.id,
  label: `${p.label} · ${p.sizeLabel}`,
}));

export default function ImagePresetsTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<PresetMode>('dimension');
  const [presetId, setPresetId] = useState<DimensionPresetId>('passport');
  const [kbOption, setKbOption] = useState<KbTargetOption>('50');
  const [customKb, setCustomKb] = useState('');
  const task = useWorkerTask<PresetsJob, PresetsResult, number>(createWorker);
  const { busy, status } = task;

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      task.reset();
    };

  const targetKb = targetKbFor(kbOption, customKb);
  const canRun = files.length > 0 && (mode === 'dimension' || targetKb !== null);
  const preset = DIMENSION_PRESETS.find((p) => p.id === presetId);

  const run = () => {
    if (!canRun) return;
    void task.run({
      files,
      options: mode === 'dimension' ? { mode, presetId } : { mode: 'kb', targetKb: targetKb ?? 0 },
    });
  };

  const result = status.state === 'done' ? status.result : null;
  const summary = result
    ? presetsSummary(result.files, result.beforeBytes, result.afterBytes)
    : null;
  const missed = result ? result.metTarget.filter((m) => !m).length : 0;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Resize photos for passport, visa or social profiles, or compress them under an exact KB size
        for upload forms.
      </p>

      <FileDrop
        files={files}
        onChange={change(setFiles)}
        accept={IMAGE_ACCEPT}
        multiple
        disabled={busy}
        label="Drop photos"
        hint="JPEG, PNG, WebP… saved as JPEG"
      />
      <HeicNote count={files.filter(isHeicFile).length} />

      {files.length > 0 ? (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Mode</span>
            <Segmented
              label="Mode"
              options={MODE_OPTIONS}
              value={mode}
              onChange={change(setMode)}
              disabled={busy}
            />
          </div>

          {mode === 'dimension' ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Preset</span>
              <Chips
                label="Preset"
                options={PRESET_CHIPS}
                value={presetId}
                onChange={change(setPresetId)}
                disabled={busy}
              />
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {preset?.width
                  ? 'Center-cropped to the exact size. Put the face in the middle of the photo.'
                  : 'Scaled so the long side is at most 1920 px; never enlarged.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Target size
                </span>
                <Chips
                  label="Target size"
                  options={KB_TARGET_OPTIONS}
                  value={kbOption}
                  onChange={change(setKbOption)}
                  disabled={busy}
                />
              </div>
              {kbOption === 'custom' ? (
                <TextInput
                  label="Custom size (KB)"
                  inputMode="decimal"
                  placeholder="e.g. 30"
                  value={customKb}
                  onChange={change(setCustomKb)}
                  disabled={busy}
                  aria-invalid={customKb !== '' && targetKb === null}
                  error={
                    customKb !== '' && targetKb === null
                      ? 'Enter a number of at least 1.'
                      : undefined
                  }
                />
              ) : null}
            </div>
          )}

          {busy ? (
            <BusyCard
              label={mode === 'kb' ? 'Finding the best quality…' : 'Resizing…'}
              value={status.state === 'running' ? status.progress : null}
              onCancel={task.cancel}
            />
          ) : (
            <Button block icon="aspect-ratio" disabled={!canRun} onClick={run}>
              {mode === 'dimension'
                ? `Resize ${plural(files.length, 'image')}`
                : `Compress ${plural(files.length, 'image')}${targetKb ? ` under ${targetKb} KB` : ''}`}
            </Button>
          )}
        </>
      ) : null}

      {result && summary ? (
        <ImageResults
          title={summary.title}
          subtitle={summary.subtitle}
          result={result}
          describe={(i) => (result.metTarget[i] ? null : 'above target')}
        >
          {missed > 0 ? (
            <Note tone="warning" icon="alert-outline">
              {missed === 1 ? 'One image' : `${missed} images`} couldn’t get under the target even
              at the smallest size, so you get the smallest version possible.
            </Note>
          ) : null}
        </ImageResults>
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
