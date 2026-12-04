import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { parseSharedFiles, toPickedFiles, type OutputFile } from '@/core/media';
import { LARGE_PDF_BYTES, PDF_MIME, usePdfPreview } from '@/core/pdf';
import {
  Button,
  Card,
  OutputCard,
  PageGrid,
  PasswordPrompt,
  Screen,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';
import { useTask } from '@/core/utils/useTask';

import { rotatePdf } from '../lib/rotate';
import { manifest } from '../manifest';

export function RotatePdfScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialFile] = useState(() => toPickedFiles(parseSharedFiles(shared))[0] ?? null);
  const [rotations, setRotations] = useState<Record<number, number>>({});

  const task = useTask<OutputFile>();
  const busy = task.state.status === 'running';
  const taskReset = task.reset;

  const onLoaded = useCallback(() => {
    setRotations({});
    taskReset();
  }, [taskReset]);

  const { doc, loading, loadError, choose, passwordRequest, unlock } = usePdfPreview(
    initialFile,
    onLoaded,
  );

  const cyclePage = (index: number) => {
    taskReset();
    setRotations((prev) => {
      const next = ((prev[index] ?? 0) + 90) % 360;
      return { ...prev, [index]: next };
    });
  };

  const rotateAll = (delta: number) => {
    if (!doc) return;
    taskReset();
    setRotations((prev) => {
      const next: Record<number, number> = {};
      for (let i = 0; i < doc.pages; i++) {
        next[i] = ((prev[i] ?? 0) + delta) % 360;
      }
      return next;
    });
  };

  const changedCount = Object.values(rotations).filter((deg) => deg % 360 !== 0).length;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Button
        label={doc ? 'Choose another PDF' : 'Choose PDF'}
        variant={doc ? 'secondary' : 'primary'}
        onPress={choose}
        disabled={busy || loading}
      />

      {loading && (
        <View style={{ alignItems: 'center', padding: spacing.lg, gap: spacing.sm }}>
          <ActivityIndicator />
          <Text muted>Reading pages…</Text>
        </View>
      )}

      {loadError && (
        <Card>
          <Text style={{ color: t.danger }}>{loadError}</Text>
        </Card>
      )}

      {passwordRequest && !loading && (
        <PasswordPrompt
          fileName={passwordRequest.file.name}
          wrongPassword={passwordRequest.wrongPassword}
          onSubmit={(password) => void unlock(password)}
        />
      )}

      {doc && (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {doc.file.name}
            </Text>
            <Text muted>
              {doc.pages} pages · {formatBytes(doc.file.size)}
            </Text>
            {doc.file.size > LARGE_PDF_BYTES && (
              <Text variant="caption" style={{ color: t.danger }}>
                Large file — saving may be slow on some phones.
              </Text>
            )}
          </Card>

          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                label="All +90°"
                variant="secondary"
                disabled={busy}
                onPress={() => rotateAll(90)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label="All 180°"
                variant="secondary"
                disabled={busy}
                onPress={() => rotateAll(180)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label="Reset"
                variant="secondary"
                disabled={busy || changedCount === 0}
                onPress={() => {
                  taskReset();
                  setRotations({});
                }}
              />
            </View>
          </View>

          <Text muted>Tap a page to rotate it 90° clockwise.</Text>

          <PageGrid
            count={doc.pages}
            thumbs={doc.thumbs}
            onToggle={cyclePage}
            rotationAt={(i) => rotations[i] ?? 0}
            badgeAt={(i) => {
              const deg = rotations[i] ?? 0;
              return deg ? `+${deg}°` : undefined;
            }}
            disabled={busy}
          />

          <Button
            label={
              changedCount > 0
                ? `Save (${changedCount} page${changedCount === 1 ? '' : 's'} rotated)`
                : 'Save rotated PDF'
            }
            disabled={changedCount === 0}
            loading={busy}
            onPress={() => task.run(() => rotatePdf(doc.file, rotations))}
          />

          {task.state.status === 'done' && (
            <OutputCard title="PDF rotated" files={[task.state.result]} mimeType={PDF_MIME} />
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
