import {
  cleanBaseName as cleanName,
  uniqueFileName as uniqueName,
} from '@everything/media/audio/recording';

export { defaultRecordingName, stripExtension } from '@everything/media/audio/recording';

export const RECORDING_EXT = '.m4a';

/** Makes a user-typed name safe as a file name (no extension). Empty if nothing usable is left. */
export const cleanBaseName = (input: string): string => cleanName(input, RECORDING_EXT);

/** `base.m4a`, or `base (2).m4a`, `base (3).m4a`… if taken (case-insensitive). */
export const uniqueFileName = (base: string, taken: Iterable<string>): string =>
  uniqueName(base, taken, RECORDING_EXT);
