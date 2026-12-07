import { DocConvertScreen } from '@/core/docs';

import { manifest } from '../manifest';

export function MarkdownToPdfScreen() {
  return (
    <DocConvertScreen
      title={manifest.title}
      hint="Turns a Markdown, HTML or text file into a PDF. Web pages are converted without scripts, styles or remote images."
      chooseLabel="Choose file"
      kinds={['markdown', 'html', 'text']}
    />
  );
}
