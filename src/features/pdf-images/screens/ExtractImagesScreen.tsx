import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';

import {
  parseSharedFiles,
  pickPdfs,
  shareFile,
  toPickedFiles,
  ZIP_MIME,
  type OutputFile,
  type PickedFile,
} from '@/core/media';
import { errorMessage, LARGE_PDF_BYTES, PdfPasswordError } from '@/core/pdf';
import {
  Button,
  Card,
  OutputCard,
  PasswordPrompt,
  ProgressBar,
  Screen,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';

import { ImageGrid } from '../components/ImageGrid';
import {
  deleteImageFiles,
  saveItemsToGallery,
  scanPdf,
  SMALL_IMAGE_PX,
  zipItems,
  type ImageItem,
  type ScanResult,
} from '../lib/output';
import { manifest } from '../manifest';

type Phase =
  | { status: 'idle' }
  | { status: 'scanning'; progress: number }
  | { status: 'password'; wrongPassword: boolean }
  | { status: 'done'; result: ScanResult }
  | { status: 'error'; message: string };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function ExtractImagesScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialFile] = useState(() => toPickedFiles(parseSharedFiles(shared))[0] ?? null);
  const [file, setFile] = useState<PickedFile | null>(initialFile);
  const [phase, setPhase] = useState<Phase>(() =>
    initialFile ? { status: 'scanning', progress: 0 } : { status: 'idle' },
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showSmall, setShowSmall] = useState(false);
  const [saving, setSaving] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [zip, setZip] = useState<OutputFile | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const scanSeq = useRef(0);
  const lastItems = useRef<readonly ImageItem[]>([]);

  /** Scans `target`; results of an older scan (a newer PDF was picked) are discarded. */
  const scan = useCallback(async (target: PickedFile, password: string | undefined, id: number) => {
    try {
      const result = await scanPdf(target, password, (progress) => {
        if (scanSeq.current === id) setPhase({ status: 'scanning', progress });
      });
      if (scanSeq.current !== id) {
        deleteImageFiles(result.items);
        return;
      }
      lastItems.current = result.items;
      setSelected(new Set(result.items.filter((i) => !i.small).map((i) => i.id)));
      setPhase({ status: 'done', result });
    } catch (e) {
      if (scanSeq.current !== id) return;
      if (e instanceof PdfPasswordError) {
        setPhase({ status: 'password', wrongPassword: e.wrongPassword });
      } else {
        setPhase({ status: 'error', message: errorMessage(e, 'Could not read this PDF.') });
      }
    }
  }, []);

  // A shared PDF arrives with the screen; `phase` already starts as scanning for it.
  useEffect(() => {
    if (!initialFile) return;
    const id = ++scanSeq.current;
    void scan(initialFile, undefined, id);
  }, [initialFile, scan]);

  // Drop this screen's temp images when leaving it.
  useEffect(() => () => deleteImageFiles(lastItems.current), []);

  const start = (target: PickedFile, password?: string) => {
    const id = ++scanSeq.current;
    deleteImageFiles(lastItems.current);
    lastItems.current = [];
    setFile(target);
    setSelected(new Set());
    setShowSmall(false);
    setZip(null);
    setNotice(null);
    setPhase({ status: 'scanning', progress: 0 });
    void scan(target, password, id);
  };

  const choose = async () => {
    const [picked] = await pickPdfs({ multiple: false });
    if (picked) start(picked);
  };

  const scanning = phase.status === 'scanning';
  const busy = scanning || saving || zipping;
  const result = phase.status === 'done' ? phase.result : null;
  const smallCount = result?.items.filter((i) => i.small).length ?? 0;
  const visible = result ? result.items.filter((i) => showSmall || !i.small) : [];
  const chosen = visible.filter((i) => selected.has(i.id));
  const hasCmyk = visible.some((i) => i.cmyk);
  const hasJp2 = visible.some((i) => i.format === 'jp2');

  const changeSelection = (next: Set<string>) => {
    setSelected(next);
    setZip(null);
    setNotice(null);
  };

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    changeSelection(next);
  };

  const onSaveGallery = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const r = await saveItemsToGallery(chosen);
      if (r.denied) {
        Alert.alert('Permission needed', 'Allow access to save images to your gallery.');
      }
      const parts = [`Saved ${plural(r.saved, 'image')} to the gallery.`];
      if (r.skippedJp2 > 0) {
        parts.push(
          `${plural(r.skippedJp2, 'JPEG 2000 image')} skipped (the gallery can't show them). Use "Share as zip" instead.`,
        );
      }
      setNotice(parts.join(' '));
    } catch (e) {
      Alert.alert('Could not save', errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const onZip = async () => {
    if (!file) return;
    setZipping(true);
    try {
      const out = await zipItems(file.name, chosen);
      setZip(out);
      await shareFile(out.uri, ZIP_MIME);
    } catch (e) {
      Alert.alert('Could not create zip', errorMessage(e));
    } finally {
      setZipping(false);
    }
  };

  const skipped = result?.summary.skipped ?? 0;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        Pulls out the original photos and pictures inside a PDF at full quality, without
        re-rendering pages. To turn whole pages into images, use &quot;PDF to images&quot;.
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
          <Text muted>{formatBytes(file.size)}</Text>
          {file.size > LARGE_PDF_BYTES && (
            <Text variant="caption" style={{ color: t.danger }}>
              Large file — this may be slow or fail on some phones.
            </Text>
          )}
        </Card>
      )}

      {phase.status === 'scanning' && (
        <Card>
          <Text>Finding images… {Math.round(phase.progress * 100)}%</Text>
          <ProgressBar progress={phase.progress} />
        </Card>
      )}

      {phase.status === 'password' && file && (
        <PasswordPrompt
          fileName={file.name}
          wrongPassword={phase.wrongPassword}
          onSubmit={(password) => start(file, password)}
        />
      )}

      {phase.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{phase.message}</Text>
        </Card>
      )}

      {result && (
        <>
          <Card>
            <Text variant="heading">
              {result.items.length === 0
                ? 'No images we can extract'
                : `${plural(result.items.length, 'image')} found`}
            </Text>
            {result.summary.found === 0 && (
              <Text muted>
                This PDF has no embedded pictures. It may be text or vector graphics only.
              </Text>
            )}
            {skipped > 0 && (
              <Text muted>{plural(skipped, 'image')} skipped (unsupported format).</Text>
            )}
            {smallCount > 0 && (
              <Text
                style={{ color: t.accent }}
                onPress={() => {
                  setShowSmall(!showSmall);
                  setZip(null);
                }}
              >
                {showSmall
                  ? `Hide ${plural(smallCount, 'small image')}`
                  : `Show ${plural(smallCount, 'small image')} (under ${SMALL_IMAGE_PX}px)`}
              </Text>
            )}
          </Card>

          {visible.length > 0 && (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text muted>
                  {chosen.length} of {visible.length} selected
                </Text>
                <Text
                  style={{ color: t.accent }}
                  onPress={() =>
                    changeSelection(
                      chosen.length === visible.length
                        ? new Set()
                        : new Set(visible.map((i) => i.id)),
                    )
                  }
                >
                  {chosen.length === visible.length ? 'Select none' : 'Select all'}
                </Text>
              </View>

              {(hasCmyk || hasJp2) && (
                <Text variant="caption" muted>
                  {hasCmyk ? 'CMYK: colours may look inverted in some viewers. ' : ''}
                  {hasJp2 ? 'JP2 (JPEG 2000): may not open on all phones.' : ''}
                </Text>
              )}

              <ImageGrid
                items={visible}
                selected={selected}
                onToggle={toggle}
                disabled={saving || zipping}
              />

              <Button
                label={`Save ${plural(chosen.length, 'image')} to gallery`}
                icon="image-plus-outline"
                onPress={onSaveGallery}
                loading={saving}
                disabled={chosen.length === 0 || zipping}
              />
              <Button
                label="Share as zip"
                icon="folder-zip-outline"
                variant="secondary"
                onPress={onZip}
                loading={zipping}
                disabled={chosen.length === 0 || saving}
              />

              {notice && (
                <Card>
                  <Text>{notice}</Text>
                </Card>
              )}

              {zip && (
                <OutputCard
                  title="Zip ready"
                  subtitle={plural(chosen.length, 'image')}
                  files={[zip]}
                  mimeType={ZIP_MIME}
                />
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
