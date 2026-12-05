import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';

import { formatBytes, REPO_URL } from '@everything/shared';

import {
  applyHistoryRetention,
  clearOutputHistory,
  clearTempCache,
  outputHistoryStats,
  tempCacheBytes,
} from '../media';
import { useAppPrefs, type HistoryMaxDays, type HistoryMaxMb, type ThemeMode } from '../prefs';
import { Button } from './Button';
import { Card } from './Card';
import { Icon } from './Icon';
import { Screen } from './Screen';
import { Segmented } from './Segmented';
import { Text } from './Text';
import { radius, spacing, useTheme } from './theme';

const THEME_OPTIONS: readonly { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

type DaysKey = '7' | '30' | '0';
const DAYS_OPTIONS: readonly { value: DaysKey; label: string }[] = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '0', label: 'Never' },
];

type CapKey = '100' | '500' | '0';
const CAP_OPTIONS: readonly { value: CapKey; label: string }[] = [
  { value: '100', label: '100 MB' },
  { value: '500', label: '500 MB' },
  { value: '0', label: 'No limit' },
];

const ENGINES = [
  { name: 'Expo', detail: 'Core runtime, filesystem, media & camera APIs' },
  { name: 'pdf-lib', detail: 'Pure client-side PDF editing, merging, forms & signing' },
  { name: 'Media3', detail: 'On-device Android video transcoding & compression' },
  { name: 'FFmpeg', detail: 'Local audio & video cutting, merging, GIFs & filters' },
  { name: 'ML Kit', detail: 'Offline document edge detection & OCR text recognition' },
  { name: 'yt-dlp', detail: 'Direct local media stream extraction' },
] as const;

/** App settings screen covering appearance, history retention, storage cleanup, and engines. */
export function SettingsScreen() {
  const t = useTheme();
  const { prefs, setThemeMode, setHistoryMaxDays, setHistoryMaxMb } = useAppPrefs();
  const [cacheBytes, setCacheBytes] = useState(() => tempCacheBytes());
  const [historyStats, setHistoryStats] = useState({ count: 0, totalBytes: 0 });
  const [clearingHistory, setClearingHistory] = useState(false);

  const version = Constants.expoConfig?.version ?? '0.0.0';

  const syncRetentionAndStats = useCallback((maxDays: HistoryMaxDays, maxMb: HistoryMaxMb) => {
    void applyHistoryRetention({ maxDays, maxMb }).then((entries) => {
      let totalBytes = 0;
      for (const e of entries) totalBytes += e.size;
      setHistoryStats({ count: entries.length, totalBytes });
      setCacheBytes(tempCacheBytes());
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void outputHistoryStats().then((stats) => {
        if (!active) return;
        setHistoryStats(stats);
        setCacheBytes(tempCacheBytes());
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const onChangeDays = (value: DaysKey) => {
    const days = Number(value) as HistoryMaxDays;
    setHistoryMaxDays(days);
    syncRetentionAndStats(days, prefs.historyMaxMb);
  };

  const onChangeCap = (value: CapKey) => {
    const mb = Number(value) as HistoryMaxMb;
    setHistoryMaxMb(mb);
    syncRetentionAndStats(prefs.historyMaxDays, mb);
  };

  const onClearTempCache = () => {
    const freed = clearTempCache();
    setCacheBytes(tempCacheBytes());
    Alert.alert(
      'Temp cache cleared',
      freed > 0
        ? `Freed ${formatBytes(freed)} of temporary files.`
        : 'Temporary cache is already empty.',
    );
  };

  const onClearOutputHistory = () => {
    if (historyStats.count === 0) return;
    Alert.alert(
      'Clear output history?',
      `This will permanently delete ${historyStats.count} saved output ${
        historyStats.count === 1 ? 'file' : 'files'
      } (${formatBytes(historyStats.totalBytes)}) from app storage.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear all',
          style: 'destructive',
          onPress: () => {
            setClearingHistory(true);
            void clearOutputHistory()
              .then((freed) => {
                setHistoryStats({ count: 0, totalBytes: 0 });
                Alert.alert(
                  'Output history cleared',
                  freed > 0 ? `Freed ${formatBytes(freed)}.` : 'Output history is empty.',
                );
              })
              .finally(() => setClearingHistory(false));
          },
        },
      ],
    );
  };

  return (
    <Screen>
      {/* Appearance */}
      <Card>
        <View style={styles.sectionHeader}>
          <View style={[styles.sectionIcon, { backgroundColor: t.accentSoft }]}>
            <Icon name="palette-outline" size={18} color={t.accent} />
          </View>
          <View style={styles.sectionText}>
            <Text variant="heading">Appearance</Text>
            <Text variant="caption" muted>
              Follow your device theme or pick Light / Dark.
            </Text>
          </View>
        </View>
        <Segmented options={THEME_OPTIONS} value={prefs.themeMode} onChange={setThemeMode} />
      </Card>

      {/* Output History Retention */}
      <Card>
        <View style={styles.sectionHeader}>
          <View style={[styles.sectionIcon, { backgroundColor: t.accentSoft }]}>
            <Icon name="clock-outline" size={18} color={t.accent} />
          </View>
          <View style={styles.sectionText}>
            <Text variant="heading">Output history retention</Text>
            <Text variant="caption" muted>
              Generated outputs are kept locally in Recent outputs until auto-cleaned or deleted.
            </Text>
          </View>
        </View>

        <Text variant="label" muted style={styles.fieldLabel}>
          AUTO-CLEAN AFTER
        </Text>
        <Segmented
          options={DAYS_OPTIONS}
          value={String(prefs.historyMaxDays) as DaysKey}
          onChange={onChangeDays}
        />

        <Text variant="label" muted style={styles.fieldLabel}>
          STORAGE CAP
        </Text>
        <Segmented
          options={CAP_OPTIONS}
          value={String(prefs.historyMaxMb) as CapKey}
          onChange={onChangeCap}
        />
      </Card>

      {/* Storage & Cleanup */}
      <Card>
        <View style={styles.sectionHeader}>
          <View style={[styles.sectionIcon, { backgroundColor: t.accentSoft }]}>
            <Icon name="database-outline" size={18} color={t.accent} />
          </View>
          <View style={styles.sectionText}>
            <Text variant="heading">Storage & cleanup</Text>
            <Text variant="caption" muted>
              Manage temporary working copies and saved outputs.
            </Text>
          </View>
        </View>

        <View style={[styles.statRow, { backgroundColor: t.surface }]}>
          <View style={styles.statMeta}>
            <Text style={styles.statTitle}>Temporary cache</Text>
            <Text variant="caption" muted>
              Shared imports and scanner working files
            </Text>
          </View>
          <Text style={styles.statValue}>{cacheBytes > 0 ? formatBytes(cacheBytes) : 'Empty'}</Text>
        </View>
        <Button
          label="Clear temp cache"
          icon="broom"
          variant="secondary"
          disabled={cacheBytes === 0}
          onPress={onClearTempCache}
        />

        <View style={[styles.statRow, { backgroundColor: t.surface, marginTop: spacing.xs }]}>
          <View style={styles.statMeta}>
            <Text style={styles.statTitle}>Output history</Text>
            <Text variant="caption" muted>
              {historyStats.count} {historyStats.count === 1 ? 'file' : 'files'} saved locally
            </Text>
          </View>
          <Text style={styles.statValue}>
            {historyStats.totalBytes > 0 ? formatBytes(historyStats.totalBytes) : 'Empty'}
          </Text>
        </View>
        <View style={styles.buttonRow}>
          <View style={styles.flex1}>
            <Button
              label="View outputs"
              icon="history"
              variant="secondary"
              onPress={() => router.push('/history')}
            />
          </View>
          <View style={styles.flex1}>
            <Button
              label="Clear history"
              icon="delete-sweep-outline"
              variant="danger"
              loading={clearingHistory}
              disabled={historyStats.count === 0}
              onPress={onClearOutputHistory}
            />
          </View>
        </View>
      </Card>

      {/* About & Engines */}
      <Card>
        <View style={styles.sectionHeader}>
          <View style={[styles.sectionIcon, { backgroundColor: t.successSoft }]}>
            <Icon name="shield-check-outline" size={18} color={t.success} />
          </View>
          <View style={styles.sectionText}>
            <Text variant="heading">About & engines</Text>
            <Text variant="caption" muted>
              Everything v{version} · MIT License
            </Text>
          </View>
        </View>

        <View style={[styles.privacyBox, { backgroundColor: t.surface, borderColor: t.border }]}>
          <Text style={{ fontWeight: '600' }}>Zero-upload privacy</Text>
          <Text variant="caption" muted>
            Every PDF edit, video compression, audio cut, OCR scan, and file encryption runs
            strictly on your device. No files or usage telemetry are ever uploaded.
          </Text>
        </View>

        <Text variant="label" muted style={styles.fieldLabel}>
          OPEN-SOURCE ENGINES
        </Text>
        <View style={styles.engineList}>
          {ENGINES.map((engine) => (
            <View key={engine.name} style={[styles.engineRow, { borderBottomColor: t.border }]}>
              <Text style={styles.engineName}>{engine.name}</Text>
              <Text variant="caption" muted style={styles.engineDetail}>
                {engine.detail}
              </Text>
            </View>
          ))}
        </View>

        <Button
          label="View source on GitHub"
          icon="github"
          variant="secondary"
          onPress={() => {
            void Linking.openURL(REPO_URL).catch((e: unknown) =>
              Alert.alert('Could not open GitHub', e instanceof Error ? e.message : String(e)),
            );
          }}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
  sectionIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionText: { flex: 1, gap: 2 },
  fieldLabel: { marginTop: spacing.xs },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
  },
  statMeta: { flex: 1, gap: 1 },
  statTitle: { fontWeight: '600' },
  statValue: { fontWeight: '700' },
  buttonRow: { flexDirection: 'row', gap: spacing.sm },
  flex1: { flex: 1 },
  privacyBox: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm + 4,
    gap: 4,
  },
  engineList: { gap: spacing.xs },
  engineRow: {
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  engineName: { fontWeight: '600' },
  engineDetail: {},
});
