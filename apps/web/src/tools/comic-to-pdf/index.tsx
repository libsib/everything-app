import { DocConverter } from '../../components/docs';

export default function ComicToPdfTool() {
  return (
    <DocConverter
      kinds={['cbz']}
      label="Drop a comic (.cbz)"
      hint="Each page image becomes a PDF page"
      textOptions={false}
    />
  );
}
