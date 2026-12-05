import {
  AUDIO_EXTRACT_FORMATS,
  AUDIO_EXTRACT_OPTIONS,
  type AudioExtractFormat,
} from '@everything/media/ffmpeg/audio-extract';

/** Same formats as the website's version of this tool (see @everything/media). */
export type AudioFormat = AudioExtractFormat;

export const FORMAT_META = AUDIO_EXTRACT_FORMATS;

export const FORMAT_OPTIONS = AUDIO_EXTRACT_OPTIONS;
