import { AUDIO_ACCEPT, VIDEO_ACCEPT } from '../../lib/ffmpeg/paths';
import { FileDrop, Note } from '../ui';
import { SizeNote } from './JobViews';
import { MediaPlayer } from './MediaPlayer';
import type { useMediaFile } from './useMediaFile';

type Props = {
  media: ReturnType<typeof useMediaFile>;
  kind: 'video' | 'audio';
  disabled?: boolean;
  /** Called after a new file is picked (e.g. to clear an old result). */
  onPicked?: (file: File | null) => void;
};

/** Pick one video/audio file, with size warnings and a native preview player. */
export function MediaPicker({ media, kind, disabled, onPicked }: Props) {
  const { file } = media;
  return (
    <>
      <FileDrop
        files={file ? [file] : []}
        onChange={(files) => {
          media.pick(files[0] ?? null);
          onPicked?.(files[0] ?? null);
        }}
        accept={kind === 'video' ? VIDEO_ACCEPT : AUDIO_ACCEPT}
        disabled={disabled}
        label={kind === 'video' ? 'Drop a video' : 'Drop an audio file'}
        hint={kind === 'video' ? 'MP4, MOV, WebM, MKV…' : 'MP3, M4A, WAV, FLAC, OGG…'}
      />
      {file ? <SizeNote bytes={file.size} /> : null}
      {file ? (
        <MediaPlayer
          kind={kind}
          blob={file}
          mediaRef={media.mediaRef}
          onInfo={media.setInfo}
          onTime={media.setCurrentMs}
        />
      ) : null}
      {file && media.info?.playable === false ? (
        <Note tone="warning" icon="alert-outline">
          Your browser can’t preview this file. FFmpeg may still read it, but tools that need a
          timeline or the video size won’t work. Try another browser, or convert it to MP4 first.
        </Note>
      ) : null}
    </>
  );
}
