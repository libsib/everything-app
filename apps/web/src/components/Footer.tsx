import { Link } from '@tanstack/react-router';

import { RELEASES_URL, REPO_URL } from '../lib/site';

export function Footer() {
  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 text-sm text-zinc-500 sm:flex-row sm:items-center sm:justify-between dark:text-zinc-400">
        <p>Everything — your files stay on your phone.</p>
        <div className="flex flex-wrap gap-4">
          <Link to="/tools" className="hover:text-zinc-900 dark:hover:text-white">
            Tools
          </Link>
          <Link to="/privacy" className="hover:text-zinc-900 dark:hover:text-white">
            Privacy
          </Link>
          <Link to="/licenses" className="hover:text-zinc-900 dark:hover:text-white">
            Licences
          </Link>
          <a href={RELEASES_URL} className="hover:text-zinc-900 dark:hover:text-white">
            Releases
          </a>
          <a href={REPO_URL} className="hover:text-zinc-900 dark:hover:text-white">
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
