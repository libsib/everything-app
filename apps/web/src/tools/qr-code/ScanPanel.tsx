import type { ScanHit } from '@everything/qr';
import { useRef, useState } from 'react';

import { Button, ErrorNote, FileDrop, Note } from '../../components/ui';
import { CameraScanner } from './CameraScanner';
import { scanImageFile } from './lib/scan';
import { ScanResult } from './ScanResult';

type Status =
  | { state: 'idle' }
  | { state: 'reading' }
  | { state: 'done'; hit: ScanHit }
  | { state: 'none' }
  | { state: 'error'; message: string };

const canUseCamera = () =>
  typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

/** Scan from an image (drop/pick) or the camera. `onHit` records the scan in history. */
export function ScanPanel({ onHit }: { onHit: (hit: ScanHit) => void }) {
  const [image, setImage] = useState<File | null>(null);
  const [camera, setCamera] = useState(false);
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  const latest = useRef<File | null>(null);

  const found = (hit: ScanHit) => {
    setStatus({ state: 'done', hit });
    onHit(hit);
  };

  const chooseImage = (files: File[]) => {
    const file = files[0] ?? null;
    latest.current = file;
    setImage(file);
    setCamera(false);
    if (!file) {
      setStatus({ state: 'idle' });
      return;
    }
    setStatus({ state: 'reading' });
    scanImageFile(file).then(
      (hit) => {
        if (latest.current !== file) return;
        if (hit) found(hit);
        else setStatus({ state: 'none' });
      },
      (e: unknown) => {
        if (latest.current === file) {
          setStatus({ state: 'error', message: e instanceof Error ? e.message : String(e) });
        }
      },
    );
  };

  const startCamera = () => {
    latest.current = null;
    setImage(null);
    setStatus({ state: 'idle' });
    setCamera(true);
  };

  return (
    <div className="flex flex-col gap-4">
      {camera ? (
        <CameraScanner
          onHit={(hit) => {
            setCamera(false);
            found(hit);
          }}
          onClose={() => setCamera(false)}
        />
      ) : (
        <>
          <FileDrop
            files={image ? [image] : []}
            onChange={chooseImage}
            accept="image/*"
            label="Drop an image with a QR code"
            hint="a photo or screenshot"
          />
          {canUseCamera() ? (
            <Button variant="secondary" icon="camera-outline" onClick={startCamera}>
              Scan with camera
            </Button>
          ) : null}
        </>
      )}

      {status.state === 'reading' ? (
        <p role="status" className="text-zinc-500 dark:text-zinc-400">
          Looking for a code…
        </p>
      ) : null}
      {status.state === 'none' ? (
        <Note tone="warning" icon="alert-outline">
          No code found in this image. Try a sharper or closer picture, with the whole code in view.
        </Note>
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
      {status.state === 'done' ? (
        <ScanResult hit={status.hit}>
          {canUseCamera() ? (
            <Button variant="secondary" icon="qrcode-scan" onClick={startCamera}>
              Scan again
            </Button>
          ) : null}
        </ScanResult>
      ) : null}
    </div>
  );
}
