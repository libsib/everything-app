import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { saveVideoToGallery } from '@/core/media';
import {
  Button,
  Card,
  Icon,
  IconButton,
  OutputCard,
  ProgressBar,
  radius,
  Screen,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatDuration } from '@/core/utils/format';

import { isValidHttpUrl, useVideoDownload } from '../hooks/useVideoDownload';
import { isDownloaderSupported } from '../lib/engine';
import { PRESET_OPTIONS, type DownloadPreset } from '../lib/presets';
import { manifest } from '../manifest';

export function DownloadVideoScreen() {
  const t = useTheme();
  const { sharedUrl } = useLocalSearchParams<{ sharedUrl?: string }>();
  const {
    url,
    setUrl,
    info,
    state,
    updating,
    updateNote,
    paste,
    loadInfo,
    start,
    cancel,
    updateEngine,
  } = useVideoDownload(sharedUrl);

  const [preset, setPreset] = useState<DownloadPreset>('720');
  const [savedUri, setSavedUri] = useState<string | null>(null);
  const [savingGallery, setSavingGallery] = useState(false);

  const busy = state.status === 'downloading';
  const loadingInfo = state.status === 'loading-info';
  const validUrl = isValidHttpUrl(url);
  const savedToGallery = state.status === 'done' && savedUri === state.output.file.uri;

  const onSaveGallery = async (uri: string) => {
    setSavingGallery(true);
    try {
      const ok = await saveVideoToGallery(uri);
      if (ok) setSavedUri(uri);
      else Alert.alert('Permission needed', 'Allow access to save videos to your gallery.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingGallery(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {Platform.OS !== 'android' ? (
        <Card>
          <Text variant="heading">Android only</Text>
          <Text muted>
            yt-dlp downloads run Python + FFmpeg natively on Android and are not supported on iOS.
          </Text>
        </Card>
      ) : (
        <>
          <Text muted>Paste a YouTube or video link to download directly on your phone.</Text>

          <Card>
            <View style={[styles.inputRow, { borderColor: t.border, backgroundColor: t.bg }]}>
              <TextInput
                value={url}
                onChangeText={setUrl}
                editable={!busy && !loadingInfo}
                placeholder="https://youtube.com/watch?v=..."
                placeholderTextColor={t.muted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="go"
                onSubmitEditing={() => loadInfo()}
                style={[styles.input, { color: t.text }]}
              />
              {url.length > 0 ? (
                <IconButton
                  icon="close"
                  label="Clear link"
                  disabled={busy || loadingInfo}
                  onPress={() => setUrl('')}
                />
              ) : null}
            </View>

            <View style={styles.row}>
              <View style={styles.flex}>
                <Button
                  label="Paste"
                  variant="secondary"
                  disabled={busy || loadingInfo}
                  onPress={paste}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  label="Check link"
                  variant="secondary"
                  loading={loadingInfo}
                  disabled={!validUrl || busy}
                  onPress={() => loadInfo()}
                />
              </View>
            </View>
          </Card>

          {info && (
            <Card>
              <View style={styles.infoRow}>
                {info.thumbnail ? (
                  <Image
                    source={{ uri: info.thumbnail }}
                    style={[styles.thumb, { borderColor: t.border }]}
                    resizeMode="cover"
                  />
                ) : null}
                <View style={styles.infoText}>
                  <Text variant="heading" numberOfLines={2}>
                    {info.title}
                  </Text>
                  <Text variant="caption" muted numberOfLines={1}>
                    {[
                      info.uploader,
                      info.durationSec > 0 ? formatDuration(info.durationSec * 1000) : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              </View>
            </Card>
          )}

          <Text variant="heading">Format & quality</Text>
          <View style={styles.presets}>
            {PRESET_OPTIONS.map((opt) => {
              const selected = opt.value === preset;
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: busy }}
                  disabled={busy}
                  onPress={() => setPreset(opt.value)}
                  style={[
                    styles.presetChip,
                    {
                      borderColor: selected ? t.accent : t.border,
                      backgroundColor: t.card,
                      opacity: busy ? 0.5 : 1,
                    },
                  ]}
                >
                  <Text style={{ fontWeight: '600', color: selected ? t.accent : t.text }}>
                    {opt.label}
                  </Text>
                  {opt.hint ? (
                    <Text variant="caption" muted>
                      {opt.hint}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {busy ? (
            <Card>
              <Text>
                Downloading… {Math.round(state.progress.fraction * 100)}%
                {state.progress.etaSec > 0 ? ` · ETA ${Math.round(state.progress.etaSec)}s` : ''}
              </Text>
              <ProgressBar progress={state.progress.fraction} />
              {state.progress.line ? (
                <Text variant="caption" muted numberOfLines={1}>
                  {state.progress.line}
                </Text>
              ) : null}
              <Button label="Cancel" variant="danger" onPress={cancel} />
            </Card>
          ) : (
            <Button
              label={preset === 'audio' ? 'Download M4A audio' : 'Download video'}
              disabled={!validUrl || loadingInfo}
              onPress={() => start(preset)}
            />
          )}

          {state.status === 'done' && (
            <>
              <OutputCard
                title="Downloaded"
                files={[state.output.file]}
                mimeType={state.output.mimeType}
              />
              {state.output.mimeType.startsWith('video/') && (
                <Button
                  label={savedToGallery ? 'Saved to gallery' : 'Save to gallery'}
                  variant="secondary"
                  loading={savingGallery}
                  disabled={savedToGallery}
                  onPress={() => onSaveGallery(state.output.file.uri)}
                />
              )}
            </>
          )}

          {state.status === 'error' && (
            <Card>
              <Text style={{ color: t.danger }}>{state.message}</Text>
            </Card>
          )}

          <Card>
            <View style={styles.updateRow}>
              <View style={styles.flex}>
                <Text style={{ fontWeight: '600' }}>yt-dlp engine</Text>
                <Text variant="caption" muted>
                  {updateNote ??
                    (isDownloaderSupported
                      ? 'Update extractors if a site fails.'
                      : 'Requires an updated native APK build.')}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Update yt-dlp"
                disabled={updating || busy || !isDownloaderSupported}
                onPress={updateEngine}
                style={({ pressed }) => [
                  styles.updateBtn,
                  {
                    borderColor: t.border,
                    opacity: updating || busy || !isDownloaderSupported ? 0.45 : pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Icon name="refresh" size={18} color={t.accent} />
                <Text style={{ color: t.accent, fontWeight: '600' }}>
                  {updating ? 'Updating…' : 'Update'}
                </Text>
              </Pressable>
            </View>
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    minHeight: 46,
  },
  input: { flex: 1, fontSize: 15, paddingVertical: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  infoRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  thumb: { width: 96, height: 60, borderRadius: radius.sm, borderWidth: 1 },
  infoText: { flex: 1, gap: 4 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  presetChip: {
    minWidth: '30%',
    flexGrow: 1,
    borderWidth: 2,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  updateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  updateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.xs + 4,
  },
});
