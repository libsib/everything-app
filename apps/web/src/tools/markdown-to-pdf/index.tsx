import { DocConverter } from '../../components/docs';

export default function MarkdownToPdfTool() {
  return (
    <DocConverter
      kinds={['markdown', 'html', 'text']}
      label="Drop a Markdown, HTML or text file"
      hint=".md, .markdown, .html, .htm or .txt"
    />
  );
}
