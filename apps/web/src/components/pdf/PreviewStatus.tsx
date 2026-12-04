import { ErrorNote } from '../ui';
import { PasswordPrompt } from './PasswordPrompt';
import type { usePdfPreview } from './usePdfPreview';

type Props = {
  file: File | null;
  preview: ReturnType<typeof usePdfPreview>;
};

/** Loading, password prompt or error for a `usePdfPreview` file. Nothing once it's open. */
export function PreviewStatus({ file, preview }: Props) {
  if (!file) return null;
  if (preview.loading) {
    return (
      <div
        role="status"
        className="flex items-center gap-3 rounded-2xl border border-zinc-200 p-5 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400"
      >
        <span className="size-5 animate-spin rounded-full border-2 border-zinc-300 border-t-indigo-600 dark:border-zinc-700 dark:border-t-indigo-400" />
        Reading pages…
      </div>
    );
  }
  if (preview.passwordRequest) {
    return (
      <PasswordPrompt
        fileName={file.name}
        wrongPassword={preview.passwordRequest.wrongPassword}
        busy={preview.unlocking}
        onSubmit={preview.unlock}
      />
    );
  }
  if (preview.error) return <ErrorNote>{preview.error}</ErrorNote>;
  return null;
}
