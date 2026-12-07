import { DocConvertScreen } from '@/core/docs';

import { manifest } from '../manifest';

export function ComicToPdfScreen() {
  return (
    <DocConvertScreen
      title={manifest.title}
      hint="Turns a CBZ comic into a PDF, one page per image, in reading order."
      chooseLabel="Choose CBZ"
      kinds={['cbz']}
      textOptions={false}
    />
  );
}
