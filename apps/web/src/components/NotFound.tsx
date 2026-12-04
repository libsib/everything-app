import { Link } from '@tanstack/react-router';

type Props = { title?: string; message?: string };

export function NotFound({
  title = 'Page not found',
  message = "There's nothing at this address.",
}: Props) {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-24 text-center">
      <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">404</p>
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">{message}</p>
      <div className="flex gap-3">
        <Link to="/" className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white">
          Go home
        </Link>
        <Link
          to="/tools"
          className="rounded-lg border border-zinc-300 px-4 py-2 font-medium dark:border-zinc-700"
        >
          Browse tools
        </Link>
      </div>
    </section>
  );
}
