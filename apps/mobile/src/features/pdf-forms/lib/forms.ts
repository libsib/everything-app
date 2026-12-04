import { baseName, type OutputFile, type PickedFile } from '@/core/media';
import {
  loadPdf,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  savePdf,
} from '@/core/pdf';

export type TextFormField = {
  name: string;
  kind: 'text';
  readOnly: boolean;
  multiline: boolean;
  maxLength?: number;
  value: string;
};

export type CheckBoxFormField = {
  name: string;
  kind: 'checkbox';
  readOnly: boolean;
  value: boolean;
};

export type DropdownFormField = {
  name: string;
  kind: 'dropdown';
  readOnly: boolean;
  options: string[];
  multiselect: boolean;
  value: string[];
};

export type RadioFormField = {
  name: string;
  kind: 'radio';
  readOnly: boolean;
  options: string[];
  value: string | null;
};

export type FormField = TextFormField | CheckBoxFormField | DropdownFormField | RadioFormField;

export type FormFieldValue = string | boolean | string[] | null;
export type FormFieldValues = Record<string, FormFieldValue>;

export type InspectedPdfForm = {
  pageCount: number;
  fields: FormField[];
  initialValues: FormFieldValues;
};

export type FillFormResult = {
  output: OutputFile;
  flattened: boolean;
};

type PdfForm = ReturnType<PDFDocument['getForm']>;

function safeGetText(field: PDFTextField): string {
  try {
    return field.getText() ?? '';
  } catch {
    return '';
  }
}

function valuesEqual(a: FormFieldValue | undefined, b: FormFieldValue | undefined): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }
  return a === b;
}

/** Reads page count and all supported AcroForm fields from a PDF. */
export async function inspectPdfForm(uri: string): Promise<InspectedPdfForm> {
  const doc = await loadPdf(uri);
  const pageCount = doc.getPageCount();
  const form = doc.getForm();
  const fields: FormField[] = [];
  const initialValues: FormFieldValues = {};

  for (const field of form.getFields()) {
    const name = field.getName();
    const readOnly = field.isReadOnly();

    if (field instanceof PDFTextField) {
      const value = safeGetText(field);
      fields.push({
        name,
        kind: 'text',
        readOnly,
        multiline: field.isMultiline(),
        maxLength: field.getMaxLength(),
        value,
      });
      initialValues[name] = value;
    } else if (field instanceof PDFCheckBox) {
      const value = field.isChecked();
      fields.push({ name, kind: 'checkbox', readOnly, value });
      initialValues[name] = value;
    } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
      const options = field.getOptions();
      const value = field.getSelected();
      fields.push({
        name,
        kind: 'dropdown',
        readOnly,
        options,
        multiselect: field.isMultiselect(),
        value,
      });
      initialValues[name] = value;
    } else if (field instanceof PDFRadioGroup) {
      const options = field.getOptions();
      const value = field.getSelected() ?? null;
      fields.push({ name, kind: 'radio', readOnly, options, value });
      initialValues[name] = value;
    }
  }

  return { pageCount, fields, initialValues };
}

function applyFieldValues(
  form: PdfForm,
  values: FormFieldValues,
  initialValues: FormFieldValues,
): void {
  for (const field of form.getFields()) {
    if (field.isReadOnly()) continue;
    const name = field.getName();
    if (!(name in values)) continue;

    const next = values[name];
    if (valuesEqual(next, initialValues[name])) continue;

    if (field instanceof PDFTextField) {
      field.setText(typeof next === 'string' ? next : '');
    } else if (field instanceof PDFCheckBox) {
      if (next) field.check();
      else field.uncheck();
    } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
      const selected = Array.isArray(next) ? next : typeof next === 'string' && next ? [next] : [];
      if (selected.length === 0) {
        field.clear();
      } else if (field.isMultiselect()) {
        field.select(selected);
      } else {
        field.select(selected[0]);
      }
    } else if (field instanceof PDFRadioGroup) {
      const selected = typeof next === 'string' ? next : null;
      if (!selected) {
        field.clear();
      } else if (field.getOptions().includes(selected)) {
        field.select(selected);
      }
    }
  }
}

/**
 * Updates appearance streams safely. Some PDFs contain non-WinAnsi characters or malformed
 * appearance dictionaries that cause Helvetica encoding to throw; falling back per-field keeps
 * remaining fields rendered and marks failing ones clean so `savePdf` doesn't re-throw.
 */
function safeUpdateAppearances(form: PdfForm): void {
  try {
    form.updateFieldAppearances();
  } catch {
    try {
      const font = form.getDefaultFont();
      for (const field of form.getFields()) {
        if (!field.needsAppearancesUpdate()) continue;
        try {
          field.defaultUpdateAppearances(font);
        } catch {
          form.markFieldAsClean(field.ref);
        }
      }
    } catch {
      for (const field of form.getFields()) {
        form.markFieldAsClean(field.ref);
      }
    }
  }
}

/** Applies edited form values, updates appearances, optionally flattens, and saves a new PDF. */
export async function fillPdfForm(
  file: PickedFile,
  values: FormFieldValues,
  initialValues: FormFieldValues,
  options: { flatten: boolean },
): Promise<FillFormResult> {
  const doc = await loadPdf(file.uri);
  const form = doc.getForm();

  applyFieldValues(form, values, initialValues);
  safeUpdateAppearances(form);

  if (options.flatten) {
    form.flatten({ updateFieldAppearances: false });
  }

  const output = await savePdf(doc, `${baseName(file.name)}-filled.pdf`);
  return { output, flattened: options.flatten };
}
