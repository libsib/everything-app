import { Link } from '@tanstack/react-router';

import { Page } from './Page';
import { buttonClass } from './ui/buttonStyles';

type Props = { title?: string; message?: string };

export function NotFound({
  title = 'Page not found',
  message = "There's nothing at this address.",
}: Props) {
  return (
    <Page>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">404</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">{message}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/" className={buttonClass('primary')}>
          Go home
        </Link>
        <Link to="/tools" className={buttonClass('secondary')}>
          Browse tools
        </Link>
      </div>
    </Page>
  );
}
