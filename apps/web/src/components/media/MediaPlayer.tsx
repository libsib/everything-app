import { useEffect, useRef, type RefObject, type SyntheticEvent } from 'react';

export type MediaInfo =
  { playable: true; durationMs: number; width: number; height: number } | { playable: false };

type Props = {
  kind: 'video' | 'audio';
  blob: Blob;
  mediaRef: RefObject<HTMLVideoElement | HTMLAudioElement | null>;
  onInfo?: (info: MediaInfo) => void;
  /** Called as playback moves (and after seeking), in ms. */
  onTime?: (ms: number) => void;
  className?: string;
};

/**
 * A native `<video>`/`<audio>` player for a local File/Blob (object URL, revoked when it
 * changes). Reports duration and displayed size once known. Recordings from MediaRecorder
 * often report an infinite duration until the end is reached, so the player seeks to the
 * end once to learn it.
 */
export function MediaPlayer({ kind, blob, mediaRef, onInfo, onTime, className = '' }: Props) {
  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;
    const url = URL.createObjectURL(blob);
    el.src = url;
    return () => {
      el.removeAttribute('src');
      el.load();
      URL.revokeObjectURL(url);
    };
  }, [blob, mediaRef]);

  const report = (el: HTMLMediaElement) => {
    const video = el as HTMLVideoElement;
    onInfo?.({
      playable: true,
      durationMs: Math.round(el.duration * 1000),
      width: kind === 'video' ? video.videoWidth : 0,
      height: kind === 'video' ? video.videoHeight : 0,
    });
  };

  const onLoadedMetadata = (e: SyntheticEvent<HTMLMediaElement>) => {
    const el = e.currentTarget;
    if (Number.isFinite(el.duration)) {
      report(el);
      return;
    }
    // Infinite duration: jump to the end, read it on durationchange, jump back.
    const onChange = () => {
      if (!Number.isFinite(el.duration)) return;
      el.removeEventListener('durationchange', onChange);
      el.currentTime = 0;
      report(el);
    };
    el.addEventListener('durationchange', onChange);
    el.currentTime = 1e9;
  };

  const common = {
    controls: true,
    preload: 'metadata' as const,
    onLoadedMetadata,
    onError: () => onInfo?.({ playable: false }),
    onTimeUpdate: (e: SyntheticEvent<HTMLMediaElement>) =>
      onTime?.(Math.round(e.currentTarget.currentTime * 1000)),
    onSeeked: (e: SyntheticEvent<HTMLMediaElement>) =>
      onTime?.(Math.round(e.currentTarget.currentTime * 1000)),
  };

  return kind === 'video' ? (
    <video
      ref={mediaRef as RefObject<HTMLVideoElement | null>}
      playsInline
      className={`max-h-[60vh] w-full rounded-lg bg-black ${className}`}
      {...common}
    />
  ) : (
    <audio
      ref={mediaRef as RefObject<HTMLAudioElement | null>}
      className={`w-full ${className}`}
      {...common}
    />
  );
}

/** A result preview: a video or audio player for a Blob. */
export function BlobMedia({ blob, kind }: { blob: Blob; kind: 'video' | 'audio' }) {
  const ref = useRef<HTMLVideoElement | HTMLAudioElement>(null);
  return <MediaPlayer kind={kind} blob={blob} mediaRef={ref} />;
}
