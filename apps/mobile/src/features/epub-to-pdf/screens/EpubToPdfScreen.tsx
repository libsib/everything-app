import { DocConvertScreen } from '@/core/docs';

import { manifest } from '../manifest';

export function EpubToPdfScreen() {
  return (
    <DocConvertScreen
      title={manifest.title}
      hint="Turns an EPUB ebook into a PDF. Each chapter starts on a new page and becomes a bookmark. DRM-protected books can't be converted."
      chooseLabel="Choose EPUB"
      kinds={['epub']}
    />
  );
}
