/**
 * Reading FFmpeg's input header (`ffmpeg -hide_banner -i <file>`, which exits non-zero
 * because no output is given) for the facts the builders need.
 */
export { parseDurationMs } from './audio-convert';

/** Args that make FFmpeg print every input's header. */
export function buildInfoArgs(inputPaths: readonly string[]): string[] {
  const args = ['-hide_banner', '-nostdin'];
  for (const p of inputPaths) args.push('-i', p);
  return args;
}

/**
 * The log split per input ("Input #0, ..." up to the next "Input #"). Index i is input i,
 * '' when FFmpeg didn't get to it (e.g. it failed on an earlier file).
 */
export function splitInputs(log: string, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const start = log.indexOf(`Input #${i},`);
    if (start < 0) {
      out.push('');
      continue;
    }
    const stops = [
      log.indexOf(`Input #${i + 1},`, start),
      log.indexOf('At least one output', start),
    ].filter((n) => n > start);
    out.push(log.slice(start, stops.length > 0 ? Math.min(...stops) : undefined));
  }
  return out;
}

/** True when the header lists an audio stream ("Stream #0:1(und): Audio: aac ..."). */
export function hasAudioStream(log: string): boolean {
  return streamLines(log).some((l) => l.includes(': Audio:'));
}

/** True when the header lists a real video stream (cover art is an attached picture). */
export function hasVideoStream(log: string): boolean {
  return streamLines(log).some((l) => l.includes(': Video:') && !l.includes('(attached pic)'));
}

/**
 * Header lines describing a stream ("    Stream #0:1(und): ..."). Plain string checks, no
 * backtracking regex: FFmpeg output is untrusted input (file names and metadata end up in it).
 */
function streamLines(log: string): string[] {
  return log.split('\n').filter((l) => /^\s*Stream #\d/.test(l));
}
