import { Alert, Image, Linking, StyleSheet, View } from 'react-native';

import { Button, Card, Icon, IconButton, radius, spacing, Text, useTheme } from '@/core/ui';
import { sensitiveFields, type GpsInfo } from '@everything/media/image/exif';
import { formatCoords, toSections, type Section } from '@everything/media/image/exif-format';
import { formatBytes } from '@everything/shared';

import { mapsUrl } from '../lib/maps';
import type { MetaPhoto, PhotoInfo } from '../lib/photos';

const KIND_LABEL: Record<PhotoInfo['kind'], string> = {
  jpeg: 'JPEG',
  png: 'PNG',
  webp: 'WebP',
  heic: 'HEIC',
  gif: 'GIF',
  unknown: 'Image',
};

type Props = {
  photo: MetaPhoto;
  info: PhotoInfo;
  disabled?: boolean;
  onRemove: () => void;
};

export function PhotoInfoCard({ photo, info, disabled, onRemove }: Props) {
  const t = useTheme();
  const { exif } = info;
  const sections = toSections(exif);
  const other = sections.find((s) => s.title === 'Other');
  const width = exif.pixelWidth || photo.width;
  const height = exif.pixelHeight || photo.height;
  const summary = [
    KIND_LABEL[info.kind],
    width && height ? `${width}×${height}` : '',
    photo.size > 0 ? formatBytes(photo.size) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card>
      <View style={styles.header}>
        <Image source={{ uri: photo.uri }} style={[styles.thumb, { borderColor: t.border }]} />
        <View style={styles.meta}>
          <Text numberOfLines={1}>{photo.name}</Text>
          <Text variant="caption" muted>
            {summary}
          </Text>
          <LocationChip hasLocation={!!exif.gps} />
        </View>
        <IconButton icon="close" label="Remove photo" disabled={disabled} onPress={onRemove} />
      </View>

      {sections
        .filter((s) => s !== other)
        .map((s) => (
          <InfoSection key={s.title} section={s} />
        ))}
      {exif.gps ? <LocationSection gps={exif.gps} /> : null}
      {other ? <InfoSection section={other} /> : null}

      {!info.parsed && (
        <Text variant="caption" muted>
          {sections.length || exif.gps
            ? 'Detailed info is read only from JPEG files; shown here is what the gallery reported.'
            : 'Detailed info is available only for JPEG photos.'}
        </Text>
      )}
      {info.parsed && !sensitiveFields(exif).length && (
        <Text variant="caption" muted>
          No hidden data found in this photo.
        </Text>
      )}
    </Card>
  );
}

function LocationChip({ hasLocation }: { hasLocation: boolean }) {
  const t = useTheme();
  const color = hasLocation ? t.danger : t.success;
  return (
    <View style={[styles.chip, { backgroundColor: hasLocation ? t.dangerSoft : t.successSoft }]}>
      <Icon
        name={hasLocation ? 'map-marker-outline' : 'map-marker-off-outline'}
        size={14}
        color={color}
      />
      <Text variant="caption" style={{ color, fontWeight: '600' }}>
        {hasLocation ? 'Contains location' : 'No location'}
      </Text>
    </View>
  );
}

function InfoSection({ section }: { section: Section }) {
  const t = useTheme();
  return (
    <View style={[styles.section, { backgroundColor: t.surface }]}>
      <Text variant="label" muted>
        {section.title.toUpperCase()}
      </Text>
      {section.rows.map((r) => (
        <View key={r.label} style={styles.row}>
          <Text muted style={styles.label}>
            {r.label}
          </Text>
          <Text style={styles.value} selectable>
            {r.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

function LocationSection({ gps }: { gps: GpsInfo }) {
  const t = useTheme();
  const openMaps = () =>
    Linking.openURL(mapsUrl(gps)).catch(() =>
      Alert.alert('No maps app', 'Could not find an app to open this location.'),
    );
  return (
    <View style={[styles.section, { backgroundColor: t.dangerSoft }]}>
      <Text variant="label" style={{ color: t.danger }}>
        LOCATION
      </Text>
      <View style={styles.warning}>
        <Icon name="alert-outline" size={18} color={t.danger} />
        <Text style={{ color: t.danger, fontWeight: '600', flex: 1 }}>
          This photo reveals where it was taken
        </Text>
      </View>
      <View style={styles.row}>
        <Text muted style={styles.label}>
          Coordinates
        </Text>
        <Text style={styles.value} selectable>
          {formatCoords(gps)}
        </Text>
      </View>
      {gps.altitude !== undefined && (
        <View style={styles.row}>
          <Text muted style={styles.label}>
            Altitude
          </Text>
          <Text style={styles.value}>{Math.round(gps.altitude)} m</Text>
        </View>
      )}
      <Button label="Open in Maps" icon="map-outline" variant="secondary" onPress={openMaps} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  thumb: { width: 56, height: 56, borderRadius: radius.sm, borderWidth: 1 },
  meta: { flex: 1, gap: 2, alignItems: 'flex-start' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    marginTop: 2,
  },
  section: { borderRadius: radius.md, padding: spacing.sm + 2, gap: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.sm },
  label: { width: 104 },
  value: { flex: 1 },
  warning: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
