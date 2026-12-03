import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import {
  parseSharedFiles,
  pickPdfs,
  toPickedFiles,
  type OutputFile,
  type PickedFile,
} from '@/core/media';
import { errorMessage, PDF_MIME, pdfLockState, type PdfLockState } from '@/core/pdf';
import {
  Button,
  Card,
  OutputCard,
  Screen,
  Segmented,
  spacing,
  Text,
  TextField,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';
import { useTask } from '@/core/utils/useTask';

import { lockPdf, unlockPdf } from '../lib/protect';
import { manifest } from '../manifest';

type Mode = 'lock' | 'unlock';

const MODES = [
  { value: 'lock', label: 'Lock', hint: 'Add password' },
  { value: 'unlock', label: 'Unlock', hint: 'Remove password' },
] as const;

const STATE_LABEL: Record<PdfLockState, string> = {
  none: 'Not protected',
  restricted: 'Restricted — opens without a password, but printing/copying may be blocked',
  password: 'Password-protected',
};

export function ProtectPdfScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [file, setFile] = useState<PickedFile | null>(
    () => toPickedFiles(parseSharedFiles(shared))[0] ?? null,
  );
  const [lockState, setLockState] = useState<PdfLockState | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('lock');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const task = useTask<OutputFile>();
  const busy = task.state.status === 'running';
  const taskReset = task.reset;

  // Inspect the file and pick the sensible mode for it.
  useEffect(() => {
    if (!file) return;
    let active = true;
    pdfLockState(file.uri).then(
      (state) => {
        if (!active) return;
        setLockState(state);
        setMode(state === 'none' ? 'lock' : 'unlock');
      },
      (e) => active && setCheckError(errorMessage(e)),
    );
    return () => {
      active = false;
    };
  }, [file]);

  const choose = async () => {
    const [picked] = await pickPdfs({ multiple: false });
    if (!picked) return;
    setLockState(null);
    setCheckError(null);
    setPassword('');
    setConfirm('');
    taskReset();
    setFile(picked);
  };

  const changeMode = (next: Mode) => {
    setMode(next);
    setPassword('');
    setConfirm('');
    taskReset();
  };

  const edit = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    if (task.state.status !== 'idle') taskReset();
  };

  const checking = Boolean(file) && !lockState && !checkError;
  const mismatch = mode === 'lock' && confirm.length > 0 && confirm !== password;
  const lockBlocked = mode === 'lock' && lockState === 'password';
  const unlockNotNeeded = mode === 'unlock' && lockState === 'none';
  const needsPassword = mode === 'lock' || lockState === 'password';

  const canRun =
    Boolean(file && lockState) &&
    !lockBlocked &&
    !unlockNotNeeded &&
    (mode === 'lock'
      ? password.length > 0 && confirm === password
      : !needsPassword || password.length > 0);

  const run = () => {
    if (!file || !canRun) return;
    void task.run(() => (mode === 'lock' ? lockPdf(file, password) : unlockPdf(file, password)));
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        Add a password to a PDF, or remove one you know. Encryption runs on your phone (AES-256).
      </Text>

      <Button
        label={file ? 'Choose another PDF' : 'Choose PDF'}
        variant={file ? 'secondary' : 'primary'}
        onPress={choose}
        disabled={busy}
      />

      {file && (
        <Card>
          <Text variant="heading" numberOfLines={1}>
            {file.name}
          </Text>
          <Text muted>
            {formatBytes(file.size)}
            {lockState ? ` · ${STATE_LABEL[lockState]}` : ''}
          </Text>
        </Card>
      )}

      {checking && (
        <View style={{ alignItems: 'center', padding: spacing.md, gap: spacing.sm }}>
          <ActivityIndicator />
          <Text muted>Checking PDF…</Text>
        </View>
      )}

      {checkError && (
        <Card>
          <Text style={{ color: t.danger }}>{checkError}</Text>
        </Card>
      )}

      {file && lockState && (
        <>
          <Segmented options={MODES} value={mode} onChange={changeMode} disabled={busy} />

          {lockBlocked ? (
            <Text muted>This PDF already has a password. Unlock it first, then lock it again.</Text>
          ) : unlockNotNeeded ? (
            <Text muted>This PDF has no password to remove.</Text>
          ) : (
            <Card>
              {needsPassword ? (
                <>
                  <TextField
                    value={password}
                    onChangeText={edit(setPassword)}
                    placeholder={mode === 'lock' ? 'New password' : 'Current password'}
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!busy}
                    accessibilityLabel={mode === 'lock' ? 'New password' : 'Current password'}
                    returnKeyType={mode === 'lock' ? 'next' : 'go'}
                    onSubmitEditing={mode === 'unlock' ? run : undefined}
                  />
                  {mode === 'lock' && (
                    <TextField
                      value={confirm}
                      onChangeText={edit(setConfirm)}
                      placeholder="Repeat password"
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      editable={!busy}
                      invalid={mismatch}
                      accessibilityLabel="Repeat password"
                      returnKeyType="go"
                      onSubmitEditing={run}
                    />
                  )}
                  {mismatch && <Text style={{ color: t.danger }}>Passwords don’t match.</Text>}
                  {mode === 'lock' && (
                    <Text variant="caption" muted>
                      There’s no way to recover a forgotten password — keep it somewhere safe.
                    </Text>
                  )}
                </>
              ) : (
                <Text muted>No password needed — the restrictions will be removed.</Text>
              )}
            </Card>
          )}

          {!lockBlocked && !unlockNotNeeded && (
            <Button
              label={mode === 'lock' ? 'Lock PDF' : 'Remove password'}
              icon={mode === 'lock' ? 'lock' : 'lock-open-variant'}
              disabled={!canRun}
              loading={busy}
              onPress={run}
            />
          )}

          {task.state.status === 'done' && (
            <OutputCard
              title={mode === 'lock' ? 'PDF locked' : 'Password removed'}
              files={[task.state.result]}
              mimeType={PDF_MIME}
            />
          )}

          {task.state.status === 'error' && (
            <Card>
              <Text style={{ color: t.danger }}>{task.state.message}</Text>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
