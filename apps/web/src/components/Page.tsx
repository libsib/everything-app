import type { ReactNode } from 'react';

/** The right-hand column: wider for tool/directory grids, narrower for focused tool views. */
export function Page({
  children,
  wide = false,
  className = '',
}: {
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`mx-auto w-full ${wide ? 'max-w-[90rem]' : 'max-w-4xl'} px-5 py-8 md:px-10 md:py-12 ${className}`}
    >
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
