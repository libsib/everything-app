import { useState } from 'react';

import { Button, Card, PasswordInput } from '../ui';

type Props = {
  fileName: string;
  wrongPassword: boolean;
  busy?: boolean;
  onSubmit: (password: string) => void;
};

/** Inline prompt for the password of an encrypted PDF (same flow as the app). */
export function PdfPasswordPrompt({ fileName, wrongPassword, busy, onSubmit }: Props) {
  const [password, setPassword] = useState('');
  return (
    <Card aria-live="polite">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (password) onSubmit(password);
        }}
      >
        <div className="min-w-0">
          <h3 className="truncate font-semibold" title={fileName}>
            {fileName}
          </h3>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            This PDF is password-protected. Enter its password to open it. The password stays in
            this tab.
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
            Open
          </Button>
        </div>
      </form>
    </Card>
  );
}
