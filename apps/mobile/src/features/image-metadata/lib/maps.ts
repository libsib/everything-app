import { Platform } from 'react-native';

import type { GpsInfo } from '@everything/media/image/exif';

export function mapsUrl({ latitude, longitude }: GpsInfo): string {
  const ll = `${latitude},${longitude}`;
  return Platform.OS === 'ios' ? `https://maps.apple.com/?ll=${ll}&q=${ll}` : `geo:${ll}?q=${ll}`;
}
