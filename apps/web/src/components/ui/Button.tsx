import type { ButtonHTMLAttributes } from 'react';

import { Icon } from '../Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  /** MaterialCommunityIcons name, shown before the label. */
  icon?: string;
  size?: 'md' | 'sm';
  /** Stretch to the container width (handy on phones). */
  block?: boolean;
};

const base =
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-zinc-950';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-indigo-600 text-white hover:bg-indigo-500 disabled:hover:bg-indigo-600',
  secondary:
    'border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800',
  danger: 'bg-red-600 text-white hover:bg-red-500 disabled:hover:bg-red-600',
  ghost:
    'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 disabled:hover:bg-transparent',
};

const sizes = {
  // 44px tall: a comfortable touch target on phones.
  md: 'min-h-11 px-4 py-2.5 text-sm',
  sm: 'min-h-9 px-3 py-1.5 text-sm',
};

/** A button. Defaults to `type="button"` so it never submits a form by accident. */
export function Button({
  variant = 'primary',
  icon,
  size = 'md',
  block,
  className = '',
  children,
  type = 'button',
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${sizes[size]} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {icon ? <Icon name={icon} size={size === 'sm' ? 18 : 20} /> : null}
      {children}
    </button>
  );
}
