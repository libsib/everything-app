import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  addAnnotation,
  annotationLabel,
  canUndo,
  createAnnotation,
  emptyHistory,
  onPage,
  placementRect,
  REDACT_NOTE,
  redactedPages,
  removeAnnotation,
  TEXT_COLOR_OPTIONS,
  TEXT_SIZE_OPTIONS,
  TOOL_OPTIONS,
  undo,
  updateAnnotation,
  WHITEOUT_NOTE,
  type EditHistory,
  type EditTool,
  type TextColor,
} from '@everything/pdf/edit/annotations';
import type { Point, Rect } from '@everything/pdf/placement';

import { deleteFile, parseSharedFiles, toPickedFiles } from '@/core/media';
import { LARGE_PDF_BYTES, PDF_MIME, usePdfPreview, type PdfThumb } from '@/core/pdf';
import {
  Button,
  Card,
  IconButton,
  OutputCard,
  PasswordPrompt,
  radius,
  Screen,
  Segmented,
  spacing,
  Text,
  TextField,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@everything/shared';
import { useTask } from '@/core/utils/useTask';

import { EditPreview } from '../components/EditPreview';
import { ToolChips } from '../components/ToolChips';
import {
  pageSizes,
  pickEditImage,
  renderEditPage,
  saveEditedPdf,
  type EditImage,
  type SaveResult,
} from '../lib/engine';
import { manifest } from '../manifest';

const A4 = { width: 595.28, height: 841.89 };
const SIZE_CHOICES = TEXT_SIZE_OPTIONS.map((o) => ({ value: String(o.value), label: o.label }));
const THUMB_W = 64;

let imageSeq = 0;

export function EditPdfScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialFile] = useState(() => toPickedFiles(parseSharedFiles(shared))[0] ?? null);
  const [pageIndex, setPageIndex] = useState(0);
  const [tool, setTool] = useState<EditTool>('text');
  const [text, setText] = useState('');
  const [textSize, setTextSize] = useState('12');
  const [textColor, setTextColor] = useState<TextColor>('black');
  const [images, setImages] = useState<ReadonlyMap<string, EditImage>>(new Map());
  const [imageId, setImageId] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [history, setHistory] = useState<EditHistory>(emptyHistory);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [progress, setProgress] = useState('');
  const [sizes, setSizes] = useState<{ uri: string; list: { width: number; height: number }[] }>();
  const [render, setRender] = useState<{ key: string; thumb: PdfThumb } | null>(null);
  const tempUris = useRef(new Set<string>());

  const task = useTask<SaveResult>();
  const busy = task.state.status === 'running';
  const taskReset = task.reset;

  const onLoaded = useCallback(() => {
    setPageIndex(0);
    setHistory(emptyHistory());
    setSelectedId(null);
    taskReset();
  }, [taskReset]);

  const { doc, loading, loadError, choose, passwordRequest, unlock } = usePdfPreview(
    initialFile,
    onLoaded,
  );
  const uri = doc?.file.uri ?? null;
  const renderKey = uri ? `${uri}#${pageIndex}` : '';

  // Page sizes in points (text size on the preview) for the open file.
  useEffect(() => {
    if (!uri) return;
    let active = true;
    pageSizes(uri).then(
      (list) => {
        if (active) setSizes({ uri, list });
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [uri]);

  // A sharp render of the page being edited; the previous one is deleted.
  useEffect(() => {
    if (!uri) return;
    let active = true;
    let made: string | null = null;
    renderEditPage(uri, pageIndex).then(
      (thumb) => {
        made = thumb.uri;
        if (active) setRender({ key: `${uri}#${pageIndex}`, thumb });
        else deleteFile(thumb.uri);
      },
      () => undefined,
    );
    return () => {
      active = false;
      if (made) deleteFile(made);
    };
  }, [uri, pageIndex]);

  // Picked images live in the cache until the screen closes.
  useEffect(() => {
    const uris = tempUris.current;
    return () => uris.forEach(deleteFile);
  }, []);

  const annotations = history.present;
  const redacted = redactedPages(annotations);
  const pagePoints = (sizes?.uri === uri ? sizes?.list[pageIndex] : undefined) ?? A4;
  const image = render?.key === renderKey ? render.thumb : (doc?.thumbs[pageIndex] ?? null);
  const imageUris = new Map([...images].map(([id, img]) => [id, img.uri]));

  const changed = (next: EditHistory) => {
    taskReset();
    setHistory(next);
  };

  const pickImage = async () => {
    const img = await pickEditImage();
    if (!img) return;
    tempUris.current.add(img.uri);
    const id = `img${++imageSeq}`;
    setImages((prev) => new Map(prev).set(id, img));
    setImageId(id);
    setHint('Now tap the page (or drag a box) to place the image.');
  };

  const place = (start: Point, end: Point) => {
    const img = imageId ? images.get(imageId) : undefined;
    const rect = placementRect({
      tool,
      start,
      end,
      page: pagePoints,
      text: { text, size: Number(textSize) },
      imageAspect: img?.aspect,
    });
    if (!rect) {
      setHint(tool === 'text' ? 'Type the text first, then tap the page.' : 'Pick an image first.');
      return;
    }
    setHint(null);
    const a = createAnnotation(tool, pageIndex, rect, {
      text,
      size: Number(textSize),
      color: textColor,
      imageId: imageId ?? undefined,
      imageAspect: img?.aspect,
    });
    changed(addAnnotation(history, a));
    setSelectedId(a.id);
  };

  const move = (id: string, rect: Rect) => changed(updateAnnotation(history, id, { rect }));
  const remove = (id: string) => {
    changed(removeAnnotation(history, id));
    if (selectedId === id) setSelectedId(null);
  };

  const save = () => {
    if (!doc || annotations.length === 0) return;
    task.run(() => saveEditedPdf(doc.file, annotations, images, setProgress));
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

          <ToolChips
            options={TOOL_OPTIONS}
            value={tool}
            onChange={(next) => {
              setTool(next);
              setHint(null);
            }}
            disabled={busy}
          />

          {tool === 'text' && (
            <Card>
              <TextField
                value={text}
                onChangeText={setText}
                placeholder="Type, then tap the page to place it"
                multiline
                accessibilityLabel="Text to add"
              />
              <Text variant="caption" muted>
                Size (pt)
              </Text>
              <Segmented options={SIZE_CHOICES} value={textSize} onChange={setTextSize} />
              <Segmented options={TEXT_COLOR_OPTIONS} value={textColor} onChange={setTextColor} />
            </Card>
          )}
          {tool === 'image' && (
            <View style={styles.row}>
              {imageId && images.get(imageId) ? (
                <Image
                  source={{ uri: images.get(imageId)!.uri }}
                  style={[styles.picked, { borderColor: t.border }]}
                  resizeMode="contain"
                />
              ) : null}
              <View style={styles.flex}>
                <Button
                  label={imageId ? 'Pick another image' : 'Pick an image'}
                  icon="image-plus-outline"
                  variant="secondary"
                  onPress={() => void pickImage()}
                  disabled={busy}
                />
              </View>
            </View>
          )}
          {tool === 'highlight' && <Text muted>Drag over the text to highlight it.</Text>}
          {tool === 'whiteout' && (
            <Card>
              <Text variant="caption">{WHITEOUT_NOTE}</Text>
            </Card>
          )}
          {tool === 'redact' && (
            <Card>
              <Text variant="caption">Drag over what to remove. {REDACT_NOTE}</Text>
            </Card>
          )}

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.strip}>
              {Array.from({ length: doc.pages }, (_, i) => {
                const thumb = doc.thumbs[i];
                const count = onPage(annotations, i).length;
                const selected = i === pageIndex;
                return (
                  <Pressable
                    key={i}
                    accessibilityRole="button"
                    accessibilityLabel={`Page ${i + 1}`}
                    accessibilityState={{ selected }}
                    disabled={busy}
                    onPress={() => {
                      setPageIndex(i);
                      setSelectedId(null);
                    }}
                    style={[
                      styles.thumb,
                      { borderColor: selected ? t.accent : t.border, backgroundColor: t.card },
                    ]}
                  >
                    {thumb ? (
                      <Image
                        source={{ uri: thumb.uri }}
                        style={{ width: THUMB_W, height: (THUMB_W * thumb.height) / thumb.width }}
                      />
                    ) : (
                      <View style={{ width: THUMB_W, height: THUMB_W * 1.41 }} />
                    )}
                    <Text variant="caption" muted>
                      {i + 1}
                      {count ? ` · ${count}` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.pageNav}>
            <IconButton
              icon="arrow-left"
              label="Previous page"
              disabled={pageIndex === 0 || busy}
              onPress={() => setPageIndex((i) => i - 1)}
            />
            <Text muted style={styles.flexCenter}>
              Page {pageIndex + 1} of {doc.pages}
            </Text>
            <IconButton
              icon="arrow-right"
              label="Next page"
              disabled={pageIndex >= doc.pages - 1 || busy}
              onPress={() => setPageIndex((i) => i + 1)}
            />
          </View>

          <EditPreview
            image={image}
            pagePoints={pagePoints}
            annotations={onPage(annotations, pageIndex)}
            imageUris={imageUris}
            tool={tool}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onPlace={place}
            onMove={move}
            disabled={busy}
          />
          <Text variant="caption" muted>
            {hint ?? 'Tap or drag on the page to add. Drag an edit to move it.'}
          </Text>

          <View style={styles.row}>
            <Text variant="heading" style={styles.flex}>
              Edits{annotations.length ? ` (${annotations.length})` : ''}
            </Text>
            {selectedId ? (
              <Button
                label="Remove"
                icon="delete-outline"
                variant="secondary"
                onPress={() => remove(selectedId)}
                disabled={busy}
              />
            ) : null}
            <Button
              label="Undo"
              icon="undo"
              variant="secondary"
              onPress={() => changed(undo(history))}
              disabled={!canUndo(history) || busy}
            />
          </View>
          {annotations.length === 0 ? (
            <Text muted>No edits yet.</Text>
          ) : (
            <Card>
              {annotations.map((a) => (
                <View key={a.id} style={styles.row}>
                  <Pressable
                    style={styles.flex}
                    accessibilityRole="button"
                    onPress={() => {
                      setPageIndex(a.page);
                      setSelectedId(a.id);
                    }}
                  >
                    <Text numberOfLines={1} style={a.id === selectedId ? styles.bold : undefined}>
                      {annotationLabel(a)}
                      <Text variant="caption" muted>
                        {'  '}page {a.page + 1}
                      </Text>
                    </Text>
                  </Pressable>
                  <IconButton
                    icon="delete-outline"
                    label={`Remove ${annotationLabel(a)}`}
                    onPress={() => remove(a.id)}
                    disabled={busy}
                  />
                </View>
              ))}
            </Card>
          )}

          {redacted.length > 0 && (
            <Card>
              <Text variant="caption">
                {redacted.length === 1 ? 'Page' : 'Pages'} {redacted.map((i) => i + 1).join(', ')}{' '}
                will be saved as {redacted.length === 1 ? 'an image' : 'images'}. {REDACT_NOTE}
              </Text>
            </Card>
          )}

          <Button
            label={busy ? progress || 'Saving…' : 'Save edited PDF'}
            icon="content-save-outline"
            onPress={save}
            loading={busy}
            disabled={annotations.length === 0}
          />

          {task.state.status === 'done' && (
            <OutputCard
              title="PDF edited"
              subtitle={
                task.state.result.redacted.length
                  ? `Redacted pages are now images`
                  : task.state.result.replaced
                    ? `${task.state.result.replaced} characters became "?"`
                    : undefined
              }
              files={[task.state.result.file]}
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

const styles = StyleSheet.create({
  loading: { alignItems: 'center', padding: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  flexCenter: { flex: 1, textAlign: 'center' },
  bold: { fontWeight: '700' },
  picked: { width: 48, height: 48, borderWidth: 1, borderRadius: radius.sm },
  strip: { flexDirection: 'row', gap: spacing.sm },
  thumb: {
    alignItems: 'center',
    gap: 2,
    padding: spacing.xs,
    borderWidth: 2,
    borderRadius: radius.sm,
  },
  pageNav: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
