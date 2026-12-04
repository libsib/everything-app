import {
  buildContact,
  buildQrMatrix,
  buildWifi,
  normalizeLink,
  type ContactFormat,
  type QrMatrix,
  type WifiSecurity,
} from '@everything/qr';
import { useMemo, useState } from 'react';

import {
  Button,
  Card,
  downloadBlob,
  ErrorNote,
  Segmented,
  TextArea,
  TextInput,
  Toggle,
} from '../../components/ui';
import { pngScale, QUIET, qrSvg } from './lib/glue';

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

/** Draws the code on a canvas with whole pixels per module and saves it as PNG. */
function downloadPng(matrix: QrMatrix) {
  const scale = pngScale(matrix);
  const px = (matrix.size + QUIET * 2) * scale;
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser can’t draw images.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, px, px);
  ctx.setTransform(scale, 0, 0, scale, QUIET * scale, QUIET * scale);
  ctx.fillStyle = '#000';
  ctx.fill(new Path2D(matrix.path));
  return new Promise<void>((resolve, reject) =>
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('The PNG couldn’t be created.'));
        return;
      }
      downloadBlob(blob, 'qr-code.png');
      resolve();
    }, 'image/png'),
  );
}

export function CreatePanel() {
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
  const [exportError, setExportError] = useState<string | null>(null);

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

  const { matrix, tooLong } = useMemo(() => {
    if (!payload) return { matrix: null, tooLong: false };
    try {
      return { matrix: buildQrMatrix(payload), tooLong: false };
    } catch {
      return { matrix: null, tooLong: true };
    }
  }, [payload]);

  const total = matrix ? matrix.size + QUIET * 2 : 0;

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_auto]">
      <div className="flex min-w-0 flex-col gap-4">
        <Segmented label="Code type" options={KINDS} value={kind} onChange={setKind} />
        <Card>
          {kind === 'text' ? (
            <TextArea label="Text" value={text} onChange={setText} placeholder="Any text" />
          ) : null}
          {kind === 'link' ? (
            <TextInput
              label="Link"
              value={link}
              onChange={setLink}
              placeholder="example.com"
              type="url"
              inputMode="url"
              autoComplete="off"
              hint={link.trim() && payload !== link.trim() ? `Encodes ${payload}` : undefined}
            />
          ) : null}
          {kind === 'wifi' ? (
            <>
              <TextInput
                label="Network name (SSID)"
                value={ssid}
                onChange={setSsid}
                autoComplete="off"
                spellCheck={false}
              />
              <Segmented
                label="Security"
                options={SECURITY}
                value={security}
                onChange={setSecurity}
              />
              {security !== 'nopass' ? (
                <TextInput
                  label="Password"
                  value={password}
                  onChange={setPassword}
                  autoComplete="off"
                  spellCheck={false}
                />
              ) : null}
              <Toggle label="Hidden network" checked={hidden} onChange={setHidden} />
            </>
          ) : null}
          {kind === 'contact' ? (
            <>
              <TextInput label="Name" value={name} onChange={setName} autoComplete="off" />
              <TextInput
                label="Phone"
                value={phone}
                onChange={setPhone}
                type="tel"
                autoComplete="off"
              />
              <TextInput
                label="Email"
                value={email}
                onChange={setEmail}
                type="email"
                autoComplete="off"
              />
              <Segmented
                label="Contact format"
                options={CONTACT_FORMATS}
                value={contactFormat}
                onChange={setContactFormat}
              />
            </>
          ) : null}
        </Card>
      </div>

      <Card className="items-center md:w-80">
        {matrix ? (
          <svg
            role="img"
            aria-label="QR code preview"
            viewBox={`${-QUIET} ${-QUIET} ${total} ${total}`}
            shapeRendering="crispEdges"
            className="aspect-square w-full max-w-72 rounded-lg border border-zinc-200 dark:border-zinc-700"
          >
            <rect x={-QUIET} y={-QUIET} width={total} height={total} fill="#fff" />
            <path d={matrix.path} fill="#000" />
          </svg>
        ) : (
          <div className="flex aspect-square w-full max-w-72 items-center justify-center rounded-lg bg-zinc-100 p-6 text-center text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
            {tooLong ? 'Too much text for one QR code. Shorten it.' : 'Your QR code shows here'}
          </div>
        )}
        <div className="flex w-full flex-col gap-2">
          <Button
            icon="download"
            block
            disabled={!matrix}
            onClick={() => {
              if (!matrix) return;
              setExportError(null);
              downloadPng(matrix).catch((e: unknown) =>
                setExportError(e instanceof Error ? e.message : String(e)),
              );
            }}
          >
            Download PNG
          </Button>
          <Button
            variant="secondary"
            icon="download"
            block
            disabled={!matrix}
            onClick={() =>
              matrix &&
              downloadBlob(new Blob([qrSvg(matrix)], { type: 'image/svg+xml' }), 'qr-code.svg')
            }
          >
            Download SVG
          </Button>
        </div>
        {exportError ? <ErrorNote>{exportError}</ErrorNote> : null}
      </Card>
    </div>
  );
}
