import type { ReactNode } from 'react';

/** `aria-describedby` / `aria-invalid` for a control inside a `Field` with the same `id`. */
export function fieldDescribedBy(id: string, hint?: ReactNode, error?: ReactNode) {
  return {
    'aria-describedby': hint || error ? `${id}-msg` : undefined,
    'aria-invalid': error ? true : undefined,
  };
}

/** Shared look for text inputs and text areas (16px text, so iOS doesn't zoom on focus). */
export const inputClass =
  'w-full rounded-xl border bg-white px-3.5 py-2.5 text-base outline-none placeholder:text-zinc-400 focus:ring-2 disabled:opacity-60 dark:bg-zinc-900';

const okBorder =
  'border-zinc-300 focus:border-indigo-500 focus:ring-indigo-500/20 dark:border-zinc-700';
const errorBorder = 'border-red-500 focus:border-red-500 focus:ring-red-500/20';

export function inputBorder(error?: ReactNode): string {
  return error ? errorBorder : okBorder;
}
