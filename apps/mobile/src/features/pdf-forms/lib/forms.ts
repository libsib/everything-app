import {
  fillForm,
  inspectForm,
  type FormFieldValues,
  type InspectedPdfForm,
} from '@everything/pdf';

import { baseName, type OutputFile, type PickedFile } from '@/core/media';
import { loadPdf, savePdf } from '@/core/pdf';

export type {
  CheckBoxFormField,
  DropdownFormField,
  FormField,
  FormFieldValue,
  FormFieldValues,
  InspectedPdfForm,
  RadioFormField,
  TextFormField,
} from '@everything/pdf';

export type FillFormResult = {
  output: OutputFile;
  flattened: boolean;
};

/** Reads page count and all supported AcroForm fields from a PDF. */
export async function inspectPdfForm(uri: string): Promise<InspectedPdfForm> {
  return inspectForm(await loadPdf(uri));
}

/** Applies edited form values, updates appearances, optionally flattens, and saves a new PDF. */
export async function fillPdfForm(
  file: PickedFile,
  values: FormFieldValues,
  initialValues: FormFieldValues,
  options: { flatten: boolean },
): Promise<FillFormResult> {
  const doc = await loadPdf(file.uri);
  fillForm(doc, values, initialValues, options);
  const output = await savePdf(doc, `${baseName(file.name)}-filled.pdf`);
  return { output, flattened: options.flatten };
}
