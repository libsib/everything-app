import { Link } from '@tanstack/react-router';

import { REPO_URL } from '../lib/site';
import { Icon } from './Icon';

const navLink =
  'rounded-md px-3 py-2 text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white';
const activeLink = 'text-zinc-900 dark:text-white';

export function Header() {
  return (
    <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/80 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/80">
      <nav className="mx-auto flex max-w-5xl items-center gap-1 px-4 py-3">
        <Link to="/" className="mr-auto flex items-center gap-2 text-lg font-semibold">
          <img src="/favicon.svg" alt="" width={28} height={28} />
          Everything
        </Link>
        <Link
          to="/"
          className={navLink}
          activeProps={{ className: activeLink }}
          activeOptions={{ exact: true }}
        >
          Home
        </Link>
        <Link to="/tools" className={navLink} activeProps={{ className: activeLink }}>
          Tools
        </Link>
        <Link to="/privacy" className={navLink} activeProps={{ className: activeLink }}>
          Privacy
        </Link>
        <a href={REPO_URL} className={navLink} target="_blank" rel="noreferrer" title="GitHub">
          <Icon name="github" size={20} />
          <span className="sr-only">GitHub</span>
        </a>
      </nav>
    </header>
  );
}
