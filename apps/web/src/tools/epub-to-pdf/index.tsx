import { DocConverter } from '../../components/docs';

export default function EpubToPdfTool() {
  return (
    <DocConverter
      kinds={['epub']}
      label="Drop an EPUB book"
      hint="EPUB without DRM; chapters become PDF bookmarks"
    />
  );
}
