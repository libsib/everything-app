import { DocConverter } from '../../components/docs';

export default function WordToPdfTool() {
  return (
    <DocConverter
      kinds={['docx']}
      label="Drop a Word document"
      hint=".docx files; old .doc files aren’t supported"
    />
  );
}
