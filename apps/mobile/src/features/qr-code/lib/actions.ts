import { Alert, Linking, Share } from 'react-native';

import type { ScanAction } from '@everything/qr';

async function openUrl(url: string): Promise<void> {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Could not open', 'No app on this device can open this.');
  }
}

/** Opens a parsed scan action, prompting first when `confirm` is set (e.g. non-HTTPS links). */
export function openScanAction(target: ScanAction): void {
  if (!target.confirm) {
    void openUrl(target.url);
    return;
  }
  Alert.alert('Open this link?', `${target.url}\n\nThis link is not secure (no https).`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Open', onPress: () => void openUrl(target.url) },
  ]);
}

/** Shares raw scanned payload via the OS share sheet. */
export function shareScanData(data: string): void {
  void Share.share({ message: data }).catch((e: unknown) =>
    Alert.alert('Could not share', e instanceof Error ? e.message : String(e)),
  );
}
