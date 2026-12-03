import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, View } from 'react-native';

import { parseSharedFiles, toPickedFiles, type OutputFile } from '@/core/media';
import { LARGE_PDF_BYTES, PDF_MIME, usePdfPreview } from '@/core/pdf';
import {
  Button,
  Card,
  OutputCard,
  PageGrid,
  PasswordPrompt,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
  type IconName,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';
import { useTask } from '@/core/utils/useTask';

import { SignaturePad } from '../components/SignaturePad';
import { SignaturePreview } from '../components/SignaturePreview';
import {
  layoutSignature,
  NUDGE_STEP,
  SIZE_OPTIONS,
  SPOT_OPTIONS,
  type Placement,
} from '../lib/placement';
import { signPdf } from '../lib/sign';
import { formatSignDate, signatureBounds, type Signature } from '../lib/signature';
import { manifest } from '../manifest';

type Scope = 'page' | 'all';

const SCOPE_OPTIONS = [
  { value: 'page', label: 'This page' },
  { value: 'all', label: 'All pages' },
] as const;

const NUDGES: { icon: IconName; label: string; dx: number; dy: number }[] = [
  { icon: 'arrow-left', label: 'Move left', dx: -1, dy: 0 },
  { icon: 'arrow-up', label: 'Move up', dx: 0, dy: -1 },
  { icon: 'arrow-down', label: 'Move down', dx: 0, dy: 1 },
  { icon: 'arrow-right', label: 'Move right', dx: 1, dy: 0 },
];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function SignPdfScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialFile] = useState(() => toPickedFiles(parseSharedFiles(shared))[0] ?? null);
  const [date] = useState(() => formatSignDate(new Date()));
  const [signature, setSignature] = useState<Signature | null>(null);
  const [padOpen, setPadOpen] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [scope, setScope] = useState<Scope>('page');
  const [placement, setPlacement] = useState<Placement>({
    size: 'medium',
    spot: 'bottom-right',
    custom: { x: 0.5, y: 0.5 },
    withDate: false,
  });

  const task = useTask<OutputFile>();
  const busy = task.state.status === 'running';
  const taskReset = task.reset;

  const onLoaded = useCallback(() => {
    setPageIndex(0);
    taskReset();
  }, [taskReset]);

  const { doc, loading, loadError, choose, passwordRequest, unlock } = usePdfPreview(
    initialFile,
    onLoaded,
  );

  const bounds = signature ? signatureBounds(signature.strokes) : null;
  const thumb = doc?.thumbs[pageIndex];

  const update = (patch: Partial<Placement>) => {
    taskReset();
    setPlacement((prev) => ({ ...prev, ...patch }));
  };

  /** Moves the signature from wherever it is now on the selected page; switches to custom. */
  const nudge = (dx: number, dy: number) => {
    if (!bounds) return;
    const page = thumb ?? { width: 210, height: 297 };
    const { centre } = layoutSignature(page, bounds.height / bounds.width, placement);
    update({
      spot: 'custom',
      custom: { x: clamp01(centre.x + dx * NUDGE_STEP), y: clamp01(centre.y + dy * NUDGE_STEP) },
    });
  };

  const run = () => {
    if (!doc || !signature) return;
    const pages = scope === 'all' ? Array.from({ length: doc.pages }, (_, i) => i) : [pageIndex];
    task.run(() => signPdf(doc.file, { signature, placement, pages, date }));
  };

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
        <View style={styles.loading}>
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

          <Button
            label={signature ? 'Redraw signature' : 'Draw signature'}
            icon="draw-pen"
            variant={signature ? 'secondary' : 'primary'}
            disabled={busy}
            onPress={() => setPadOpen(true)}
          />

          {signature && bounds && (
            <>
              <Text variant="heading">Page</Text>
              <Segmented
                options={SCOPE_OPTIONS}
                value={scope}
                onChange={(v) => {
                  taskReset();
                  setScope(v);
                }}
                disabled={busy}
              />
              <Text muted>
                {scope === 'all'
                  ? 'Signs every page. Tap a page to preview it.'
                  : 'Tap the page to sign.'}
              </Text>
              <PageGrid
                count={doc.pages}
                thumbs={doc.thumbs}
                selected={new Set([pageIndex])}
                onToggle={(i) => {
                  taskReset();
                  setPageIndex(i);
                }}
                disabled={busy}
              />

              <SignaturePreview
                thumb={thumb}
                signature={signature}
                bounds={bounds}
                placement={placement}
                date={date}
              />

              <Text variant="heading">Position</Text>
              <Segmented
                options={SPOT_OPTIONS}
                value={placement.spot}
                onChange={(spot) => update({ spot })}
                disabled={busy}
              />
              <View style={styles.row}>
                {NUDGES.map((n) => (
                  <View key={n.icon} style={styles.flex}>
                    <Button
                      label=""
                      accessibilityLabel={n.label}
                      icon={n.icon}
                      variant="secondary"
                      disabled={busy}
                      onPress={() => nudge(n.dx, n.dy)}
                    />
                  </View>
                ))}
              </View>

              <Text variant="heading">Size</Text>
              <Segmented
                options={SIZE_OPTIONS}
                value={placement.size}
                onChange={(size) => update({ size })}
                disabled={busy}
              />

              <View style={styles.switchRow}>
                <Text style={styles.flex}>Add today&apos;s date under signature</Text>
                <Switch
                  value={placement.withDate}
                  onValueChange={(withDate) => update({ withDate })}
                  disabled={busy}
                />
              </View>

              <Button
                label={
                  scope === 'all' ? `Sign all ${doc.pages} pages` : `Sign page ${pageIndex + 1}`
                }
                onPress={run}
                loading={busy}
              />
            </>
          )}

          {task.state.status === 'done' && (
            <OutputCard title="PDF signed" files={[task.state.result]} mimeType={PDF_MIME} />
          )}

          {task.state.status === 'error' && (
            <Card>
              <Text style={{ color: t.danger }}>{task.state.message}</Text>
            </Card>
          )}
        </>
      )}

      <SignaturePad
        visible={padOpen}
        initial={signature}
        onCancel={() => setPadOpen(false)}
        onDone={(next) => {
          taskReset();
          setSignature(next);
          setPadOpen(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center', padding: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
