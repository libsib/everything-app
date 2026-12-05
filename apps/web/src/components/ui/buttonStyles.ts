export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'md' | 'sm';

/** Focus ring shared by buttons, links styled as buttons and other controls. */
export const focusRing =
  'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

const base = `inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-fg hover:bg-accent-hover disabled:hover:bg-accent',
  secondary:
    'border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50 disabled:hover:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-900 dark:disabled:hover:bg-zinc-950',
  danger:
    'border border-red-300 bg-white text-red-700 hover:bg-red-50 disabled:hover:bg-white dark:border-red-900 dark:bg-zinc-950 dark:text-red-400 dark:hover:bg-red-950/40 dark:disabled:hover:bg-zinc-950',
  ghost:
    'text-zinc-700 hover:bg-zinc-100 disabled:hover:bg-transparent dark:text-zinc-300 dark:hover:bg-zinc-800',
};

const sizes: Record<ButtonSize, string> = {
  md: 'min-h-10 px-4 py-2',
  sm: 'min-h-8 px-3 py-1',
};

/** Classes for a button, or a link that should look like one. */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
  return `${base} ${variants[variant]} ${sizes[size]}`;
}
