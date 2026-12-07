import { DocConvertScreen } from '@/core/docs';

import { manifest } from '../manifest';

export function WordToPdfScreen() {
  return (
    <DocConvertScreen
      title={manifest.title}
      hint="Turns a Word document (.docx) into a PDF with real, selectable text. Layout is simplified: text, headings, lists, tables and images are kept."
      chooseLabel="Choose Word file"
      kinds={['docx']}
    />
  );
}
