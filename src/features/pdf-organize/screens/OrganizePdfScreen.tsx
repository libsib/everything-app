import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { parseSharedFiles, toPickedFiles, type OutputFile } from '@/core/media';
import { LARGE_PDF_BYTES, PDF_MIME, usePdfPreview } from '@/core/pdf';
import {
  Button,
  Card,
  IconButton,
  OutputCard,
  PageGrid,
  PasswordPrompt,
  radius,
  Screen,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';
import { useTask } from '@/core/utils/useTask';

import { isReordered, organizePdf } from '../lib/organize';
import { manifest } from '../manifest';

const identity = (count: number) => Array.from({ length: count }, (_, i) => i);
const plural = (n: number) => `${n} page${n === 1 ? '' : 's'}`;

export function OrganizePdfScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialFile] = useState(() => toPickedFiles(parseSharedFiles(shared))[0] ?? null);
  /** Source page index (0-based) for each output position. */
  const [order, setOrder] = useState<number[]>([]);
  /** Selected output position, if any. */
  const [selected, setSelected] = useState<number | null>(null);

  const task = useTask<OutputFile>();
  const busy = task.state.status === 'running';
  const taskReset = task.reset;

  const onLoaded = useCallback(
    (pages: number) => {
      setOrder(identity(pages));
      setSelected(null);
      taskReset();
    },
    [taskReset],
  );

  const { doc, loading, loadError, choose, passwordRequest, unlock } = usePdfPreview(
    initialFile,
    onLoaded,
  );

  const edit = (next: number[], nextSelected: number | null) => {
    taskReset();
    setOrder(next);
    setSelected(nextSelected);
  };

  const move = (from: number, to: number) => {
    const next = [...order];
    const [page] = next.splice(from, 1);
    next.splice(to, 0, page);
    edit(next, to);
  };

  const duplicate = (at: number) => {
    const next = [...order];
    next.splice(at + 1, 0, order[at]);
    edit(next, at + 1);
  };

  const remove = (at: number) => {
    edit(
      order.filter((_, i) => i !== at),
      null,
    );
  };

  const changed = doc ? isReordered(order, doc.pages) : false;
  const thumbs = doc && doc.thumbs.length > 0 ? order.map((src) => doc.thumbs[src]) : [];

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
              {plural(doc.pages)} → {plural(order.length)} · {formatBytes(doc.file.size)}
            </Text>
            {doc.file.size > LARGE_PDF_BYTES && (
              <Text variant="caption" style={{ color: t.danger }}>
                Large file — saving may be slow on some phones.
              </Text>
            )}
          </Card>

          <Text muted>Tap a page to select it, then move, duplicate or delete it.</Text>

          {selected !== null && (
            <View style={[styles.toolbar, { backgroundColor: t.surface, borderColor: t.border }]}>
              <Text style={{ flex: 1 }}>
                Page {selected + 1} (original {order[selected] + 1})
              </Text>
              <IconButton
                icon="arrow-left"
                label="Move left"
                disabled={busy || selected === 0}
                onPress={() => move(selected, selected - 1)}
              />
              <IconButton
                icon="arrow-right"
                label="Move right"
                disabled={busy || selected === order.length - 1}
                onPress={() => move(selected, selected + 1)}
              />
              <IconButton
                icon="content-duplicate"
                label="Duplicate"
                disabled={busy}
                onPress={() => duplicate(selected)}
              />
              <IconButton
                icon="delete-outline"
                label="Delete"
                disabled={busy}
                onPress={() => remove(selected)}
              />
            </View>
          )}

          {order.length === 0 ? (
            <Card>
              <Text muted>All pages removed. Reset to start over.</Text>
            </Card>
          ) : (
            <PageGrid
              count={order.length}
              thumbs={thumbs}
              selected={selected === null ? undefined : new Set([selected])}
              onToggle={(i) => setSelected((prev) => (prev === i ? null : i))}
              badgeAt={(i) => (order[i] !== i ? `p.${order[i] + 1}` : undefined)}
              disabled={busy}
            />
          )}

          <Button
            label="Reset"
            variant="secondary"
            disabled={busy || !changed}
            onPress={() => edit(identity(doc.pages), null)}
          />

          <Button
            label={changed ? `Save (${plural(order.length)})` : 'Save organized PDF'}
            disabled={!changed || order.length === 0}
            loading={busy}
            onPress={() => task.run(() => organizePdf(doc.file, order))}
          />

          {task.state.status === 'done' && (
            <OutputCard title="PDF organized" files={[task.state.result]} mimeType={PDF_MIME} />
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

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
  },
});
