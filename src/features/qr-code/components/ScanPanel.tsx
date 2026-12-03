import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, StyleSheet, View } from 'react-native';

import { Button, Card, Icon, radius, spacing, Text, useTheme } from '@/core/ui';

import { BARCODE_TYPES, scanImageFromGallery, type ScanHit } from '../lib/engine';
import { recordScan } from '../lib/history';
import { ScanResultCard } from './ScanResultCard';

export function ScanPanel() {
  const t = useTheme();
  const focused = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();
  const [hit, setHit] = useState<ScanHit | null>(null);
  const [scanningImage, setScanningImage] = useState(false);
  // The camera fires many events per second; only the first one counts.
  const locked = useRef(false);

  const acceptHit = (next: ScanHit) => {
    locked.current = true;
    setHit(next);
    void recordScan(next);
  };

  const onScanned = ({ type, data }: BarcodeScanningResult) => {
    if (locked.current) return;
    acceptHit({ type, data });
  };

  const scanAgain = () => {
    locked.current = false;
    setHit(null);
  };

  const fromImage = async () => {
    setScanningImage(true);
    try {
      const found = await scanImageFromGallery();
      if (found === undefined) return;
      if (!found) {
        Alert.alert('No code found', 'Try a sharper image where the code fills most of the frame.');
        return;
      }
      acceptHit(found);
    } catch (e) {
      Alert.alert('Could not scan image', e instanceof Error ? e.message : String(e));
    } finally {
      setScanningImage(false);
    }
  };

  const imageButton = (
    <Button
      label="Scan from image"
      icon="image-search-outline"
      variant="secondary"
      onPress={fromImage}
      loading={scanningImage}
    />
  );

  if (hit) return <ScanResultCard hit={hit} onScanAgain={scanAgain} />;

  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={t.accent} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <>
        <Card>
          <View style={styles.permHeader}>
            <Icon name="camera-off-outline" size={22} color={t.muted} />
            <Text variant="heading">Camera access needed</Text>
          </View>
          {permission.canAskAgain ? (
            <>
              <Text muted>Allow the camera to scan QR codes and barcodes.</Text>
              <Button label="Allow camera" icon="camera-outline" onPress={requestPermission} />
            </>
          ) : (
            <>
              <Text muted>
                Camera access was turned off. Allow it for Everything in your device settings.
              </Text>
              <Button label="Open settings" icon="cog-outline" onPress={Linking.openSettings} />
            </>
          )}
        </Card>
        {imageButton}
      </>
    );
  }

  return (
    <>
      <View style={[styles.cameraBox, { borderColor: t.border, backgroundColor: '#000' }]}>
        {/* Only one camera preview may run at a time — unmount when the screen is hidden. */}
        {focused ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }}
            onBarcodeScanned={onScanned}
          />
        ) : null}
        <View style={styles.frame} />
      </View>
      <Text muted style={styles.hint}>
        Point the camera at a QR code or barcode.
      </Text>
      {imageButton}
    </>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing.xl, alignItems: 'center' },
  permHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cameraBox: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    width: '62%',
    aspectRatio: 1,
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: radius.lg,
    pointerEvents: 'none',
  },
  hint: { textAlign: 'center' },
});
