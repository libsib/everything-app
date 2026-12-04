import { useState } from 'react';

import { Button, Card, PasswordInput } from '../ui';

type Props = {
  fileName: string;
  wrongPassword: boolean;
  busy?: boolean;
  /** Button text, e.g. "Open" or "Continue". */
  action?: string;
  onSubmit: (password: string) => void;
};

/** Asks for the password of an encrypted PDF, inline (like the app's prompt). */
export function PasswordPrompt({
  fileName,
  wrongPassword,
  busy,
  action = 'Open',
  onSubmit,
}: Props) {
  const [password, setPassword] = useState('');
  return (
    <Card aria-live="polite">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (password && !busy) onSubmit(password);
        }}
      >
        <div>
          <h3 className="truncate font-semibold" title={fileName}>
            {fileName}
          </h3>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            This PDF is password-protected. Enter its password to open it.
          </p>
        </div>
        <PasswordInput
          label="PDF password"
          value={password}
          onChange={setPassword}
          disabled={busy}
          autoFocus
          error={wrongPassword ? 'Wrong password. Try again.' : undefined}
        />
        <div>
          <Button type="submit" icon="lock-open-variant-outline" disabled={!password || busy}>
            {busy ? 'Opening…' : action}
          </Button>
        </div>
      </form>
    </Card>
  );
}
