import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import {
  mimeForName,
  parseSharedFiles,
  pickAnyFile,
  toPickedFiles,
  type OutputFile,
  type PickedFile,
} from '@/core/media';
import {
  Button,
  Card,
  Icon,
  OutputCard,
  ProgressBar,
  Screen,
  Segmented,
  spacing,
  Text,
  TextField,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';
import { useTask } from '@/core/utils/useTask';

import { KeyFilePanel, type LoadedKey } from '../components/KeyFilePanel';
import { TextResult } from '../components/TextResult';
import { decryptFile, encryptFile, peekFile, type Peek, type Progress } from '../lib/fileio';
import {
  cipherInfo,
  DEFAULT_CIPHER,
  type CipherId,
  type Header,
  type KeySource,
} from '../lib/format';
import type { Secret } from '../lib/keys';
import { randomBytes } from '../lib/random';
import { passwordStrength } from '../lib/strength';
import { nativeScrypt } from '../lib/native';
import { decryptText, encryptText, peekArmored } from '../lib/text';
import { manifest } from '../manifest';

type Mode = 'encrypt' | 'decrypt';
type Input = 'file' | 'text';

type Result =
  | { kind: 'file'; title: string; subtitle: string; file: OutputFile; mimeType: string }
  | { kind: 'text'; title: string; text: string; mono: boolean };

const MODES = [
  { value: 'encrypt', label: 'Encrypt' },
  { value: 'decrypt', label: 'Decrypt' },
] as const;

const INPUTS = [
  { value: 'file', label: 'File' },
  { value: 'text', label: 'Text' },
] as const;

const SOURCES = [
  { value: 'password', label: 'Password' },
  { value: 'keyfile', label: 'Key file' },
] as const;

const CIPHER_OPTIONS = [
  { value: 'aes-256-gcm', label: 'AES-GCM', hint: 'Standard' },
  { value: 'chacha20-poly1305', label: 'ChaCha20', hint: 'Fast' },
  { value: 'xchacha20-poly1305', label: 'XChaCha20', hint: 'Long nonce' },
] as const;

const SOURCE_LABEL: Record<KeySource, string> = { password: 'password', keyfile: 'key file' };

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function FileEncryptScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [file, setFile] = useState<PickedFile | null>(
    () => toPickedFiles(parseSharedFiles(shared))[0] ?? null,
  );
  const [peek, setPeek] = useState<{ uri: string; result: Peek } | null>(null);
  const [mode, setMode] = useState<Mode>('encrypt');
  const [input, setInput] = useState<Input>('file');
  const [cipher, setCipher] = useState<CipherId>(DEFAULT_CIPHER);
  const [source, setSource] = useState<KeySource>('password');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [key, setKey] = useState<LoadedKey | null>(null);
  const [text, setText] = useState('');
  const [progress, setProgress] = useState<Progress | null>(null);
  const jobRef = useRef<{ cancelled: boolean } | null>(null);

  const task = useTask<Result>();
  const busy = task.state.status === 'running';
  const taskReset = task.reset;

  // Look at the chosen file: if it's one of ours, switch to Decrypt.
  useEffect(() => {
    if (!file) return;
    let active = true;
    peekFile(file.uri).then(
      (result) => {
        if (!active) return;
        setPeek({ uri: file.uri, result });
        setMode(result.kind === 'plain' ? 'encrypt' : 'decrypt');
      },
      (e) => {
        if (active) setPeek({ uri: file.uri, result: { kind: 'broken', message: messageOf(e) } });
      },
    );
    return () => {
      active = false;
    };
  }, [file]);

  const filePeek = file && peek?.uri === file.uri ? peek.result : null;

  const textPeek = useMemo(() => {
    if (mode !== 'decrypt' || input !== 'text' || !text.trim()) return null;
    try {
      return { header: peekArmored(text).header, error: null };
    } catch (e) {
      return { header: null, error: messageOf(e) };
    }
  }, [mode, input, text]);

  /** Header of the thing being decrypted, once known. */
  const decryptHeader: Header | null =
    mode !== 'decrypt'
      ? null
      : input === 'file'
        ? filePeek?.kind === 'encrypted'
          ? filePeek.parsed.header
          : null
        : (textPeek?.header ?? null);

  const activeSource: KeySource | null =
    mode === 'encrypt' ? source : (decryptHeader?.keySource ?? null);

  const secret: Secret | null =
    activeSource === 'password' && password
      ? { kind: 'password', password }
      : activeSource === 'keyfile' && key
        ? { kind: 'keyfile', key: key.key }
        : null;

  const mismatch =
    mode === 'encrypt' && activeSource === 'password' && confirm.length > 0 && confirm !== password;
  const strength = passwordStrength(password);

  const haveInput = input === 'file' ? Boolean(file && filePeek) : text.length > 0;
  const canRun =
    !busy &&
    haveInput &&
    secret !== null &&
    (mode === 'encrypt'
      ? activeSource !== 'password' || confirm === password
      : decryptHeader !== null);

  const resetResult = () => {
    if (task.state.status !== 'idle') taskReset();
  };

  const edit = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    resetResult();
  };

  const choose = async () => {
    const picked = await pickAnyFile();
    if (!picked) return;
    setPeek(null);
    taskReset();
    setFile(picked);
  };

  const changeMode = (next: Mode) => {
    setMode(next);
    setPassword('');
    setConfirm('');
    if (input === 'text') setText('');
    taskReset();
  };

  const changeInput = (next: Input) => {
    setInput(next);
    taskReset();
  };

  const run = () => {
    if (!canRun || !secret) return;
    const job = { cancelled: false };
    jobRef.current = job;
    setProgress(null);
    const onProgress = (p: Progress) => {
      if (jobRef.current === job && !job.cancelled) setProgress(p);
    };
    const onKdfProgress = (fraction: number) => onProgress({ phase: 'kdf', fraction });
    const opts = { onProgress, isCancelled: () => job.cancelled };

    void task.run(async (): Promise<Result> => {
      if (input === 'text') {
        if (mode === 'encrypt') {
          const armored = await encryptText(text, {
            cipher,
            secret,
            random: randomBytes,
            onKdfProgress,
            kdf: nativeScrypt,
            isCancelled: () => job.cancelled,
          });
          return { kind: 'text', title: 'Encrypted text', text: armored, mono: true };
        }
        const plain = await decryptText(text, secret, onKdfProgress, nativeScrypt);
        return { kind: 'text', title: 'Decrypted text', text: plain, mono: false };
      }

      if (!file) throw new Error('Choose a file first.');
      if (mode === 'encrypt') {
        const out = await encryptFile(file, cipher, secret, opts);
        return {
          kind: 'file',
          title: 'File encrypted',
          subtitle: `${cipherInfo(cipher).label} · ${SOURCE_LABEL[secret.kind]}`,
          file: out,
          mimeType: 'application/octet-stream',
        };
      }
      const { file: out, originalName } = await decryptFile(file.uri, secret, opts);
      return {
        kind: 'file',
        title: 'File decrypted',
        subtitle: `Restored “${originalName}”`,
        file: out,
        mimeType: mimeForName(originalName),
      };
    });
  };

  const cancel = () => {
    if (jobRef.current) jobRef.current.cancelled = true;
    jobRef.current = null;
    setProgress(null);
    taskReset();
  };

  const verb = mode === 'encrypt' ? 'Encrypting' : 'Decrypting';
  const progressLabel =
    !progress || progress.phase === 'kdf'
      ? activeSource === 'password'
        ? 'Deriving key from password… (slow on purpose, to resist guessing)'
        : 'Preparing…'
      : `${verb}… ${Math.round(progress.fraction * 100)}%`;

  const runLabel = `${mode === 'encrypt' ? 'Encrypt' : 'Decrypt'} ${input === 'file' ? 'file' : 'text'}`;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        Lock any file or text so only someone with the password or key file can open it. Everything
        happens on your phone.
      </Text>

      <Segmented options={MODES} value={mode} onChange={changeMode} disabled={busy} />
      <Segmented options={INPUTS} value={input} onChange={changeInput} disabled={busy} />

      {input === 'file' ? (
        <>
          <Button
            label={file ? 'Choose another file' : 'Choose file'}
            variant={file ? 'secondary' : 'primary'}
            icon="file-outline"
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
                {filePeek?.kind === 'encrypted' ? ' · Encrypted by this app' : ''}
                {filePeek?.kind === 'plain' ? ' · Not encrypted' : ''}
              </Text>
              {!filePeek && (
                <View style={styles.row}>
                  <ActivityIndicator />
                  <Text muted>Checking file…</Text>
                </View>
              )}
              {filePeek?.kind === 'broken' && (
                <Text style={{ color: t.danger }}>{filePeek.message}</Text>
              )}
            </Card>
          )}
          {mode === 'decrypt' && filePeek?.kind === 'plain' && (
            <Text muted>
              This file isn’t encrypted by this app, so there’s nothing to decrypt. Switch to
              Encrypt to lock it.
            </Text>
          )}
        </>
      ) : (
        <Card>
          <TextField
            value={text}
            onChangeText={edit(setText)}
            placeholder={
              mode === 'encrypt' ? 'Text to encrypt' : 'Paste text starting with EVRYENC1:'
            }
            multiline
            autoCapitalize="none"
            autoCorrect={mode === 'encrypt'}
            editable={!busy}
            accessibilityLabel={mode === 'encrypt' ? 'Text to encrypt' : 'Encrypted text'}
          />
          {mode === 'decrypt' && (
            <Button
              label="Paste"
              icon="content-paste"
              variant="secondary"
              disabled={busy}
              onPress={() => {
                void Clipboard.getStringAsync().then((s) => {
                  setText(s);
                  taskReset();
                });
              }}
            />
          )}
          {textPeek?.error ? <Text style={{ color: t.danger }}>{textPeek.error}</Text> : null}
        </Card>
      )}

      {mode === 'encrypt' ? (
        <>
          <Text variant="label" muted>
            ALGORITHM
          </Text>
          <Segmented
            options={CIPHER_OPTIONS}
            value={cipher}
            onChange={(c) => {
              setCipher(c);
              resetResult();
            }}
            disabled={busy}
          />
          <Text variant="caption" muted>
            {cipherInfo(cipher).label}: {cipherInfo(cipher).hint}
          </Text>

          <Text variant="label" muted>
            LOCK WITH
          </Text>
          <Segmented
            options={SOURCES}
            value={source}
            onChange={(s) => {
              setSource(s);
              resetResult();
            }}
            disabled={busy}
          />
        </>
      ) : decryptHeader ? (
        <Card>
          <View style={styles.row}>
            <Icon name="shield-lock-outline" size={20} color={t.accent} />
            <Text style={styles.grow}>
              Encrypted with {cipherInfo(decryptHeader.cipher).label} and a{' '}
              {SOURCE_LABEL[decryptHeader.keySource]}.
              {input === 'file' && decryptHeader.name ? ` Restores “${decryptHeader.name}”.` : ''}
            </Text>
          </View>
        </Card>
      ) : null}

      {activeSource === 'password' && (
        <Card>
          <TextField
            value={password}
            onChangeText={edit(setPassword)}
            placeholder="Password"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
            accessibilityLabel="Password"
            returnKeyType={mode === 'encrypt' ? 'next' : 'go'}
            onSubmitEditing={mode === 'decrypt' ? run : undefined}
          />
          {mode === 'encrypt' && (
            <>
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
              {mismatch && <Text style={{ color: t.danger }}>Passwords don’t match.</Text>}
              {strength.label ? (
                <Text
                  variant="caption"
                  style={{
                    color:
                      strength.level >= 3 ? t.success : strength.level >= 2 ? t.text : t.danger,
                  }}
                >
                  Strength: {strength.label}
                </Text>
              ) : null}
            </>
          )}
        </Card>
      )}

      {activeSource === 'keyfile' && (
        <KeyFilePanel
          canGenerate={mode === 'encrypt'}
          cipher={cipher}
          value={key}
          onChange={(k) => {
            setKey(k);
            resetResult();
          }}
          disabled={busy}
        />
      )}

      {mode === 'encrypt' && (
        <Card>
          <View style={styles.row}>
            <Icon name="alert-outline" size={20} color={t.danger} />
            <Text style={[styles.grow, { color: t.danger }]}>
              If you lose the {activeSource === 'keyfile' ? 'key file' : 'password'}, the data is
              gone for good. Nobody can recover it — not us, not anyone.
            </Text>
          </View>
        </Card>
      )}

      {busy ? (
        <Card>
          <Text muted>{progressLabel}</Text>
          <ProgressBar progress={progress?.fraction ?? 0} />
          <Button label="Cancel" variant="danger" icon="close" onPress={cancel} />
        </Card>
      ) : (
        <Button
          label={runLabel}
          icon={mode === 'encrypt' ? 'lock-outline' : 'lock-open-variant-outline'}
          disabled={!canRun}
          onPress={run}
        />
      )}

      {task.state.status === 'done' &&
        (task.state.result.kind === 'file' ? (
          <OutputCard
            title={task.state.result.title}
            subtitle={task.state.result.subtitle}
            files={[task.state.result.file]}
            mimeType={task.state.result.mimeType}
          />
        ) : (
          <TextResult
            title={task.state.result.title}
            value={task.state.result.text}
            mono={task.state.result.mono}
          />
        ))}

      {task.state.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{task.state.message}</Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1 },
});
