/** A spinner with a short message, while a file is read. */
export function LoadingNote({ children }: { children: string }) {
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-lg border border-zinc-200 p-5 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400"
    >
      <span className="size-5 animate-spin rounded-full border-2 border-zinc-300 border-t-accent dark:border-zinc-700" />
      {children}
    </div>
  );
}
