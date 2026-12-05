import type { ButtonHTMLAttributes } from 'react';

import { Icon } from '../Icon';
import { buttonClass, type ButtonSize, type ButtonVariant } from './buttonStyles';

export type { ButtonVariant };

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  /** MaterialCommunityIcons name, shown before the label. */
  icon?: string;
  size?: ButtonSize;
  /** Stretch to the container width (handy on phones). */
  block?: boolean;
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
      className={`${buttonClass(variant, size)} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 18} /> : null}
      {children}
    </button>
  );
}
