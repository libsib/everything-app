/**
 * Self-checks for the option/preset tables and estimates: compress-to-target, video/audio
 * compress presets and video to GIF.
 * Run: bun run --cwd packages/media test
 * Exits non-zero on the first failure.
 */
import { AUDIO_PRESETS } from '../src/audio/compress';
import { detectCompressKind } from '../src/compress-hub';
import {
  detectTargetKind,
  parseTargetBytes,
  PDF_TARGET_PASSES,
  TARGET_PRESETS,
} from '../src/compress-target';
import { DEFAULT_PRESET, estimateOutputBytes, PRESETS } from '../src/video/compress';
import { estimateGifBytes } from '../src/video/gif';

let passed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n     ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(1);
  }
}
function eq<T>(actual: T, expected: T) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`expected ${b}\n     got      ${a}`);
}

check('target kind from MIME type, then extension', () => {
  eq(detectTargetKind('x.bin', 'application/pdf'), 'pdf');
  eq(detectTargetKind('x.bin', 'video/mp4'), 'video');
  eq(detectTargetKind('photo.HEIC'), 'image');
  eq(detectTargetKind('clip.mkv', ''), 'video');
  eq(detectTargetKind('notes.txt'), null);
  eq(detectTargetKind('noext'), null);
});

check('custom target sizes parse to bytes', () => {
  eq(parseTargetBytes('1,5', 'MB'), 1_572_864);
  eq(parseTargetBytes(' 200 ', 'KB'), 204_800);
  eq(parseTargetBytes('0', 'KB'), null);
  eq(parseTargetBytes('-1', 'KB'), null);
  eq(parseTargetBytes('1e3', 'KB'), null);
  eq(TARGET_PRESETS[0].bytes, 100 * 1024);
});

check('compress hub picks a compressor by MIME type, then extension', () => {
  eq(detectCompressKind('a.bin', 'audio/mpeg'), 'audio');
  eq(detectCompressKind('scan.PDF'), 'pdf');
  eq(detectCompressKind('voice.m4a', ''), 'audio');
  eq(detectCompressKind('photo.heic'), 'image');
  eq(detectCompressKind('notes.txt'), null);
});

check('PDF target passes get smaller and lower quality', () => {
  for (let i = 1; i < PDF_TARGET_PASSES.length; i++) {
    const [a, b] = [PDF_TARGET_PASSES[i - 1], PDF_TARGET_PASSES[i]];
    if (!(b.maxEdge < a.maxEdge && b.quality < a.quality)) throw new Error(`pass ${i}`);
  }
});

check('video compress estimate is capped at the input size', () => {
  const balanced = PRESETS.find((p) => p.id === DEFAULT_PRESET)!;
  // (2 Mbit/s + 128 kbit/s) × 10 s / 8
  eq(estimateOutputBytes(balanced, 10_000, 0), 2_660_000);
  eq(estimateOutputBytes(balanced, 10_000, 1_000), 1_000);
});

check('presets are ordered smallest to largest', () => {
  const v = PRESETS.map((p) => p.videoBitrate);
  eq(
    v,
    [...v].sort((a, b) => a - b),
  );
  const a = AUDIO_PRESETS.map((p) => p.bitrate);
  eq(
    a,
    [...a].sort((x, y) => x - y),
  );
});

check('gif size guess', () => {
  eq(estimateGifBytes(320, 180, 10, 3), Math.round(320 * 180 * 10 * 3 * 0.12));
});

console.log(`\n${passed} checks passed`);
