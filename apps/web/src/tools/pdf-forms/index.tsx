import type { FormField, FormFieldValue, FormFieldValues, InspectedPdfForm } from '@everything/pdf';
import { useId, useState } from 'react';

import { BusyCard, DownloadCard } from '../../components/pdf-preview/JobCards';
import { PdfPasswordPrompt } from '../../components/pdf-preview/PdfPasswordPrompt';
import {
  Button,
  Card,
  ErrorNote,
  FileDrop,
  formatBytes,
  inputBorder,
  inputClass,
  TextArea,
  TextInput,
  Toggle,
} from '../../components/ui';
import { baseName, PDF_ACCEPT, plural } from '../../lib/pdfFiles';
import { useWorkerTask } from '../../lib/useWorkerTask';
import type { FormsJob, FormsResult } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-forms' });

type Loaded = InspectedPdfForm & { file: File; password?: string };

export default function PdfFormsTool() {
  const [file, setFile] = useState<File | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [values, setValues] = useState<FormFieldValues>({});
  const [flatten, setFlatten] = useState(true);
  const inspect = useWorkerTask<FormsJob, FormsResult>(createWorker);
  const fill = useWorkerTask<FormsJob, FormsResult>(createWorker);

  const open = async (target: File, password?: string) => {
    setFile(target);
    setLoaded(null);
    setValues({});
    fill.reset();
    const result = await inspect.run({ kind: 'inspect', file: target, password });
    if (result?.kind !== 'form') return;
    setLoaded({ ...result.form, file: target, password });
    setValues(result.form.initialValues);
  };

  const update = (name: string, next: FormFieldValue) => {
    fill.reset();
    setValues((prev) => ({ ...prev, [name]: next }));
  };

  const save = () => {
    if (!loaded) return;
    void fill.run({
      kind: 'fill',
      file: loaded.file,
      password: loaded.password,
      values,
      initialValues: loaded.initialValues,
      flatten,
    });
  };

  const locked =
    inspect.status.state === 'done' && inspect.status.result.kind === 'locked'
      ? inspect.status.result
      : null;
  const filled =
    fill.status.state === 'done' && fill.status.result.kind === 'filled'
      ? fill.status.result
      : null;
  const busy = fill.busy;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Fill text fields, checkboxes, dropdowns and radio options in a PDF form.
      </p>

      <FileDrop
        files={file ? [file] : []}
        onChange={(files) => {
          const next = files[0];
          if (next) void open(next);
          else {
            inspect.reset();
            fill.reset();
            setFile(null);
            setLoaded(null);
          }
        }}
        accept={PDF_ACCEPT}
        disabled={busy || inspect.busy}
        label="Drop a PDF form"
        hint="PDF files only"
      />

      {inspect.busy ? <BusyCard label="Reading form fields…" value={null} /> : null}

      {locked && file ? (
        <PdfPasswordPrompt
          key={String(locked.wrongPassword)}
          fileName={file.name}
          wrongPassword={locked.wrongPassword}
          onSubmit={(pw) => void open(file, pw)}
        />
      ) : null}

      {inspect.status.state === 'error' ? <ErrorNote>{inspect.status.message}</ErrorNote> : null}

      {loaded ? (
        <>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {plural(loaded.pageCount, 'page')} · {formatBytes(loaded.file.size)} ·{' '}
            {plural(loaded.fields.length, 'field')}
          </p>

          {loaded.fields.length === 0 ? (
            <Card>
              <h3 className="font-semibold">No interactive form fields</h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                This PDF doesn’t contain fillable form fields (text boxes, checkboxes, dropdowns or
                radio buttons).
              </p>
            </Card>
          ) : (
            <form
              className="flex flex-col gap-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!busy) save();
              }}
            >
              <Card>
                <h3 className="font-semibold">Form fields</h3>
                {loaded.fields.map((field, i) => (
                  <FieldEditor
                    key={`${i}:${field.name}`}
                    field={field}
                    value={values[field.name]}
                    disabled={busy}
                    onChange={(next) => update(field.name, next)}
                  />
                ))}
              </Card>

              <Card>
                <Toggle
                  label="Flatten form"
                  hint={
                    flatten
                      ? 'Locks the filled values onto the pages so they can’t be edited.'
                      : 'Keeps the form fields editable in PDF viewers.'
                  }
                  checked={flatten}
                  onChange={(next) => {
                    fill.reset();
                    setFlatten(next);
                  }}
                  disabled={busy}
                />
              </Card>

              {busy ? (
                <BusyCard label="Saving the filled PDF…" value={null} onCancel={fill.cancel} />
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" icon="content-save-outline">
                    {flatten ? 'Fill & flatten PDF' : 'Save filled PDF'}
                  </Button>
                  <Button
                    variant="secondary"
                    icon="refresh"
                    onClick={() => {
                      fill.reset();
                      setValues(loaded.initialValues);
                    }}
                  >
                    Reset values
                  </Button>
                </div>
              )}
            </form>
          )}

          {filled ? (
            <DownloadCard
              title={filled.flattened ? 'Form filled & flattened' : 'Form filled'}
              subtitle={formatBytes(filled.blob.size)}
              blob={filled.blob}
              name={`${baseName(loaded.file.name)}-filled.pdf`}
            />
          ) : null}
          {fill.status.state === 'error' ? <ErrorNote>{fill.status.message}</ErrorNote> : null}
        </>
      ) : null}
    </div>
  );
}

const readOnlyNote = (field: FormField) => (field.readOnly ? 'Read-only' : undefined);

/** One control per field kind, generated from `inspectForm`. */
function FieldEditor({
  field,
  value,
  disabled,
  onChange,
}: {
  field: FormField;
  value: FormFieldValue | undefined;
  disabled: boolean;
  onChange: (next: FormFieldValue) => void;
}) {
  const id = useId();
  const off = disabled || field.readOnly;

  if (field.kind === 'checkbox') {
    return (
      <Toggle
        label={field.name}
        hint={readOnlyNote(field)}
        checked={Boolean(value)}
        onChange={onChange}
        disabled={off}
      />
    );
  }

  if (field.kind === 'text') {
    const text = typeof value === 'string' ? value : '';
    const common = {
      label: field.name,
      value: text,
      onChange,
      disabled: off,
      maxLength: field.maxLength,
      hint:
        readOnlyNote(field) ??
        (field.maxLength ? `${text.length} / ${field.maxLength} characters` : undefined),
    };
    return field.multiline ? <TextArea {...common} /> : <TextInput {...common} />;
  }

  if (field.kind === 'dropdown') {
    const selected = Array.isArray(value) ? value : [];
    if (field.options.length === 0) {
      return <EmptyOptions name={field.name} />;
    }
    if (field.multiselect) {
      return (
        <fieldset className="flex flex-col gap-2" disabled={off}>
          <legend className="mb-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
            {field.name}{' '}
            <span className="font-normal text-zinc-500">
              ({field.readOnly ? 'read-only' : 'pick any'})
            </span>
          </legend>
          {field.options.map((opt, i) => (
            <label key={`${i}:${opt}`} className="flex items-center gap-2.5">
              <input
                type="checkbox"
                className="size-4 accent-indigo-600"
                checked={selected.includes(opt)}
                onChange={(e) =>
                  onChange(
                    e.target.checked ? [...selected, opt] : selected.filter((o) => o !== opt),
                  )
                }
              />
              {opt}
            </label>
          ))}
        </fieldset>
      );
    }
    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          {field.name}
        </label>
        <select
          id={id}
          value={selected[0] ?? ''}
          disabled={off}
          onChange={(e) => onChange(e.target.value ? [e.target.value] : [])}
          className={`${inputClass} ${inputBorder()}`}
        >
          <option value="">(none)</option>
          {field.options.map((opt, i) => (
            <option key={`${i}:${opt}`} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        {field.readOnly ? <p className="text-sm text-zinc-500">Read-only</p> : null}
      </div>
    );
  }

  // Radio group.
  const current = typeof value === 'string' ? value : null;
  if (field.options.length === 0) return <EmptyOptions name={field.name} />;
  return (
    <fieldset className="flex flex-col gap-2" disabled={off}>
      <legend className="mb-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
        {field.name}
        {field.readOnly ? <span className="font-normal text-zinc-500"> (read-only)</span> : null}
      </legend>
      {field.options.map((opt, i) => (
        <label key={`${i}:${opt}`} className="flex items-center gap-2.5">
          <input
            type="radio"
            name={id}
            className="size-4 accent-indigo-600"
            checked={current === opt}
            onChange={() => onChange(opt)}
          />
          {opt}
        </label>
      ))}
      {current !== null ? (
        <div>
          <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
            Clear choice
          </Button>
        </div>
      ) : null}
    </fieldset>
  );
}

function EmptyOptions({ name }: { name: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{name}</span>
      <span className="text-sm text-zinc-500">No options defined in this field.</span>
    </div>
  );
}
