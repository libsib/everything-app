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
  'w-full rounded-md border bg-white px-3 py-2 text-base outline-none placeholder:text-zinc-400 focus:ring-1 disabled:opacity-60 sm:text-[15px] dark:bg-zinc-950 dark:placeholder:text-zinc-500';

const okBorder = 'border-zinc-300 focus:border-accent focus:ring-accent dark:border-zinc-700';
const errorBorder = 'border-red-500 focus:border-red-500 focus:ring-red-500';

export function inputBorder(error?: ReactNode): string {
  return error ? errorBorder : okBorder;
}
