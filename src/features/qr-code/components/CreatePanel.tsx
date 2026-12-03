import { useRef, useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';

import { saveImageToGallery, type OutputFile } from '@/core/media';
import {
  Button,
  Card,
  OutputCard,
  radius,
  Segmented,
  spacing,
  Text,
  TextField,
  useTheme,
} from '@/core/ui';

import { exportQrPng, type QrViewRef } from '../lib/engine';
import {
  buildContact,
  buildWifi,
  normalizeLink,
  type ContactFormat,
  type WifiSecurity,
} from '../lib/payload';
import { buildQrMatrix, type QrMatrix } from '../lib/qr';
import { QrPreview } from './QrPreview';

type Kind = 'text' | 'link' | 'wifi' | 'contact';

const KINDS = [
  { value: 'text', label: 'Text' },
  { value: 'link', label: 'Link' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'contact', label: 'Contact' },
] as const;

const SECURITY = [
  { value: 'WPA', label: 'WPA/WPA2' },
  { value: 'WEP', label: 'WEP' },
  { value: 'nopass', label: 'None' },
] as const;

const CONTACT_FORMATS = [
  { value: 'mecard', label: 'MECARD', hint: 'Smaller code' },
  { value: 'vcard', label: 'vCard', hint: 'Widest support' },
] as const;

const PREVIEW_SIZE = 240;

export function CreatePanel() {
  const t = useTheme();
  const [kind, setKind] = useState<Kind>('text');
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [ssid, setSsid] = useState('');
  const [password, setPassword] = useState('');
  const [security, setSecurity] = useState<WifiSecurity>('WPA');
  const [hidden, setHidden] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [contactFormat, setContactFormat] = useState<ContactFormat>('mecard');
  const [output, setOutput] = useState<{ file: OutputFile; payload: string } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [savingGallery, setSavingGallery] = useState(false);
  const [savedGallery, setSavedGallery] = useState(false);
  const previewRef = useRef<QrViewRef>(null);

  const payload = (() => {
    switch (kind) {
      case 'text':
        return text;
      case 'link':
        return normalizeLink(link);
      case 'wifi':
        return ssid ? buildWifi({ ssid, password, security, hidden }) : '';
      case 'contact':
        return name.trim() || phone.trim() || email.trim()
          ? buildContact({ name, phone, email }, contactFormat)
          : '';
    }
  })();

  let matrix: QrMatrix | null = null;
  let tooLong = false;
  if (payload) {
    try {
      matrix = buildQrMatrix(payload);
    } catch {
      tooLong = true;
    }
  }

  // An export only stays visible while it still matches what's on screen.
  const currentOutput = output && output.payload === payload ? output.file : null;

  const onExport = async () => {
    if (!matrix) return;
    setExporting(true);
    try {
      const file = await exportQrPng(previewRef);
      setOutput({ file, payload });
      setSavedGallery(false);
    } catch (e) {
      Alert.alert('Could not export', e instanceof Error ? e.message : String(e));
    } finally {
      setExporting(false);
    }
  };

  const onSaveGallery = async (file: OutputFile) => {
    setSavingGallery(true);
    try {
      if (await saveImageToGallery(file.uri)) setSavedGallery(true);
      else Alert.alert('Permission needed', 'Allow access to save images to your gallery.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingGallery(false);
    }
  };

  return (
    <>
      <Segmented options={KINDS} value={kind} onChange={setKind} />

      <Card>
        {kind === 'text' ? (
          <TextField
            value={text}
            onChangeText={setText}
            placeholder="Any text"
            multiline
            autoCorrect={false}
          />
        ) : null}

        {kind === 'link' ? (
          <TextField
            value={link}
            onChangeText={setLink}
            placeholder="example.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
        ) : null}

        {kind === 'wifi' ? (
          <>
            <TextField
              value={ssid}
              onChangeText={setSsid}
              placeholder="Network name (SSID)"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Segmented options={SECURITY} value={security} onChange={setSecurity} />
            {security !== 'nopass' ? (
              <TextField
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                autoCapitalize="none"
                autoCorrect={false}
              />
            ) : null}
            <View style={styles.switchRow}>
              <Text style={styles.flex}>Hidden network</Text>
              <Switch
                value={hidden}
                onValueChange={setHidden}
                trackColor={{ true: t.accent, false: t.border }}
              />
            </View>
          </>
        ) : null}

        {kind === 'contact' ? (
          <>
            <TextField value={name} onChangeText={setName} placeholder="Name" />
            <TextField
              value={phone}
              onChangeText={setPhone}
              placeholder="Phone"
              keyboardType="phone-pad"
            />
            <TextField
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
            />
            <Segmented
              options={CONTACT_FORMATS}
              value={contactFormat}
              onChange={setContactFormat}
            />
          </>
        ) : null}
      </Card>

      <Card style={styles.previewCard}>
        {matrix ? (
          <View style={[styles.previewFrame, { borderColor: t.border }]}>
            <QrPreview ref={previewRef} matrix={matrix} maxSize={PREVIEW_SIZE} />
          </View>
        ) : (
          <View style={[styles.placeholder, { backgroundColor: t.surface }]}>
            <Text muted style={styles.placeholderText}>
              {tooLong ? 'Too much text for one QR code — shorten it.' : 'Your QR code shows here'}
            </Text>
          </View>
        )}
        <Button
          label="Export PNG"
          icon="download"
          onPress={onExport}
          disabled={!matrix}
          loading={exporting}
        />
      </Card>

      {currentOutput ? (
        <>
          <OutputCard title="QR code ready" files={[currentOutput]} mimeType="image/png" />
          <Button
            label={savedGallery ? 'Saved to gallery' : 'Save to gallery'}
            icon={savedGallery ? 'check' : 'image-outline'}
            variant="secondary"
            disabled={savedGallery}
            loading={savingGallery}
            onPress={() => onSaveGallery(currentOutput)}
          />
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  previewCard: { alignItems: 'stretch' },
  previewFrame: {
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  placeholder: {
    alignSelf: 'center',
    width: PREVIEW_SIZE,
    height: PREVIEW_SIZE,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  placeholderText: { textAlign: 'center' },
});
