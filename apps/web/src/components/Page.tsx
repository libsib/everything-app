import type { ReactNode } from 'react';

/** The right-hand column: a readable width with generous whitespace. */
export function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`mx-auto w-full max-w-3xl px-5 py-8 md:px-10 md:py-14 ${className}`}>
      {children}
    </div>
  );
}

type HeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  /** Small gray line under the description. */
  meta?: ReactNode;
};

/** Page title, one-line description and an optional gray meta line. */
export function PageHeader({ title, description, meta }: HeaderProps) {
  return (
    <header className="mb-8">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description ? <p className="mt-2 text-zinc-600 dark:text-zinc-400">{description}</p> : null}
      {meta ? <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">{meta}</p> : null}
    </header>
  );
}
