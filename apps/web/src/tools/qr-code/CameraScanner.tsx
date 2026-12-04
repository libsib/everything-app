import type { ScanHit } from '@everything/qr';
import { useEffect, useRef, useState } from 'react';

import { Button, ErrorNote } from '../../components/ui';
import { decodeCanvas, drawScaled } from './lib/scan';

const SCAN_EVERY_MS = 250;

function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera access was blocked. Allow it in your browser’s site settings, or scan an image instead.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No camera was found on this device. Scan an image instead.';
  }
  if (name === 'NotReadableError') return 'The camera is in use by another app.';
  return 'The camera couldn’t be started. Scan an image instead.';
}

type Props = { onHit: (hit: ScanHit) => void; onClose: () => void };

/** Live camera preview that decodes a few frames per second until it finds a code. */
export function CameraScanner({ onHit, onClose }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const hitRef = useRef(onHit);
  useEffect(() => {
    hitRef.current = onHit;
  }, [onHit]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const canvas = document.createElement('canvas');

    const tick = async () => {
      const v = video.current;
      if (stopped || !v) return;
      if (v.readyState >= 2 && v.videoWidth > 0) {
        drawScaled(canvas, v, v.videoWidth, v.videoHeight);
        try {
          const hit = await decodeCanvas(canvas);
          if (hit && !stopped) {
            hitRef.current(hit);
            return;
          }
        } catch {
          // A bad frame; try the next one.
        }
      }
      if (!stopped) timer = setTimeout(() => void tick(), SCAN_EVERY_MS);
    };

    if (!navigator.mediaDevices?.getUserMedia) {
      // Reported from a callback so the effect itself never sets state synchronously.
      queueMicrotask(() => setError('This browser can’t use the camera here. Scan an image.'));
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(
        async (s) => {
          if (stopped) {
            s.getTracks().forEach((t) => t.stop());
            return;
          }
          stream = s;
          const v = video.current;
          if (!v) return;
          v.srcObject = s;
          await v.play().catch(() => {});
          setReady(true);
          void tick();
        },
        (e: unknown) => {
          if (!stopped) setError(cameraError(e));
        },
      );

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <ErrorNote>{error}</ErrorNote>
      ) : (
        <div className="relative overflow-hidden rounded-2xl bg-black">
          <video
            ref={video}
            muted
            playsInline
            aria-label="Camera preview"
            className="aspect-[4/3] w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[15%] rounded-2xl border-2 border-white/80"
          />
          <p
            role="status"
            className="absolute inset-x-0 bottom-0 bg-black/50 p-2 text-center text-sm text-white"
          >
            {ready ? 'Point the camera at a code' : 'Starting the camera…'}
          </p>
        </div>
      )}
      <Button variant="secondary" icon="close" onClick={onClose}>
        Stop camera
      </Button>
    </div>
  );
}
