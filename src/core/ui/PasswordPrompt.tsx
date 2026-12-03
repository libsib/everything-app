import { useState } from 'react';

import { Button } from './Button';
import { Card } from './Card';
import { Text } from './Text';
import { TextField } from './TextField';
import { useTheme } from './theme';

type Props = {
  fileName: string;
  wrongPassword: boolean;
  busy?: boolean;
  onSubmit: (password: string) => void;
};

/** Asks for the password of an encrypted file. */
export function PasswordPrompt({ fileName, wrongPassword, busy, onSubmit }: Props) {
  const t = useTheme();
  const [password, setPassword] = useState('');
  const submit = () => {
    if (password) onSubmit(password);
  };

  return (
    <Card>
      <Text variant="heading" numberOfLines={1}>
        {fileName}
      </Text>
      <Text muted>This PDF is password-protected. Enter its password to open it.</Text>
      <TextField
        value={password}
        onChangeText={setPassword}
        placeholder="Password"
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        editable={!busy}
        returnKeyType="go"
        onSubmitEditing={submit}
        invalid={wrongPassword}
        accessibilityLabel="PDF password"
      />
      {wrongPassword && <Text style={{ color: t.danger }}>Wrong password. Try again.</Text>}
      <Button
        label="Open"
        icon="lock-open-variant"
        onPress={submit}
        disabled={!password}
        loading={busy}
      />
    </Card>
  );
}
