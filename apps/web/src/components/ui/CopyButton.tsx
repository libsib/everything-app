import { useEffect, useRef, useState } from 'react';

import { Button, type ButtonVariant } from './Button';

type Props = {
  /** The text to copy. */
  text: string;
  label?: string;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
};

type State = 'idle' | 'copied' | 'failed';

/** Copies `text` with `navigator.clipboard` and shows "Copied" for a moment. */
export function CopyButton({ text, label = 'Copy', variant = 'secondary', size = 'sm' }: Props) {
  const [state, setState] = useState<State>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    let next: State = 'copied';
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // No clipboard permission, or not a secure context.
      next = 'failed';
    }
    setState(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 1500);
  };

  return (
    <Button
      variant={variant}
      size={size}
      icon={state === 'copied' ? 'check' : 'content-copy'}
      onClick={() => void copy()}
      aria-live="polite"
    >
      {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}
    </Button>
  );
}
