/**
 * Self-checks for the smaller FFmpeg builders: video speed, audio cut (+ timeline selection),
 * video to MP3 and the shared path/log helpers.
 * Run: bun run --cwd packages/media test
 * Exits non-zero on the first failure.
 */
import { lastLogLine, toLocalPath } from '../src';
import {
  fullSelection,
  MIN_SELECTION_MS,
  ringtoneSelection,
  withEnd,
  withStart,
  xToMs,
} from '../src/audio/cut-selection';
import {
  buildCutArgs,
  clampFade,
  copyTarget,
  outputTarget,
  toLocalPath as cutLocalPath,
} from '../src/ffmpeg/audio-cut';
import {
  buildAtempoChain,
  buildSpeedArgs,
  expectedOutputDurationSec,
  outputSuffix,
  toLocalPath as speedLocalPath,
} from '../src/ffmpeg/video-speed';
import {
  buildMp3Args,
  formatFFmpegError,
  toLocalPath as mp3LocalPath,
} from '../src/ffmpeg/video-to-mp3';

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
function throwsWith(fn: () => unknown, message: string) {
  try {
    fn();
  } catch (e) {
    eq(e instanceof Error ? e.message : String(e), message);
    return;
  }
  throw new Error('expected a throw');
}

// --- shared helpers ------------------------------------------------------

check('toLocalPath decodes file:// and keeps each feature its own message', () => {
  eq(toLocalPath('file:///data/a%20b.mp4', 'x'), '/data/a b.mp4');
  eq(toLocalPath('/data/x.mp4', 'x'), '/data/x.mp4');
  throwsWith(
    () => speedLocalPath('content://media/1'),
    'Only local video files are supported (got content://). Pick the file again.',
  );
  throwsWith(
    () => cutLocalPath('content://media/1'),
    'Only local files can be cut (got content://). Pick the file again.',
  );
  throwsWith(
    () => mp3LocalPath('nope'),
    'Only local files can be converted (got nope). Pick the file again.',
  );
});

check('lastLogLine returns the last non-blank line', () => {
  eq(lastLogLine('a\n  b  \n\n'), 'b');
  eq(lastLogLine(''), '');
});

// --- video speed ---------------------------------------------------------

check('atempo chain stays within [0.5, 2]', () => {
  eq(buildAtempoChain(1), []);
  eq(buildAtempoChain(0.25), ['atempo=0.5', 'atempo=0.5']);
  eq(buildAtempoChain(4), ['atempo=2.0', 'atempo=2']);
  eq(buildAtempoChain(1.5), ['atempo=1.5']);
});

check('mute at 1x is a stream copy without audio', () => {
  eq(buildSpeedArgs('/in.mp4', '/out.mp4', { speed: 1, mute: true, reverse: false }), [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-i',
    '/in.mp4',
    '-map',
    '0:v:0',
    '-c:v',
    'copy',
    '-an',
    '-movflags',
    '+faststart',
    '/out.mp4',
  ]);
});

check('2x reverse re-encodes video and audio filters', () => {
  const args = buildSpeedArgs('/in.mp4', '/out.mp4', { speed: 2, mute: false, reverse: true });
  eq(args[args.indexOf('-vf') + 1], 'reverse,setpts=0.5*PTS');
  eq(args[args.indexOf('-af') + 1], 'areverse,atempo=2');
  eq(outputSuffix({ speed: 2, mute: false, reverse: true }), '-2x-rev');
  eq(expectedOutputDurationSec(10_000, 2), 5);
});

// --- audio cut -----------------------------------------------------------

check('copy targets follow the source container', () => {
  eq(copyTarget('song.MP3'), { ext: '.mp3', mime: 'audio/mpeg' });
  eq(copyTarget('clip.mov'), { ext: '.m4a', mime: 'audio/mp4' });
  eq(copyTarget('noext'), null);
  eq(outputTarget('x.wav', 'mp3'), { ext: '.mp3', mime: 'audio/mpeg' });
});

check('fades are capped at half the clip and written as afade', () => {
  eq(clampFade(5, 4), 2);
  const args = buildCutArgs('/in.mp3', '/out.m4a', {
    startSec: 1,
    lengthSec: 4,
    fadeInSec: 1,
    fadeOutSec: 5,
    format: 'm4a',
    bitrate: '192',
  });
  eq(args[args.indexOf('-af') + 1], 'afade=t=in:st=0:d=1.000,afade=t=out:st=2.000:d=2.000');
  eq(args.slice(-5), ['-b:a', '192k', '-movflags', '+faststart', '/out.m4a']);
});

check('stream copy ignores fades', () => {
  const args = buildCutArgs('/in.mp3', '/out.mp3', {
    startSec: 0,
    lengthSec: 4,
    fadeInSec: 1,
    fadeOutSec: 1,
    format: 'copy',
    bitrate: '128',
  });
  eq(args.includes('-af'), false);
  eq(args.slice(-3), ['-c:a', 'copy', '/out.mp3']);
});

check('selection keeps a minimum length and stays in the file', () => {
  const sel = fullSelection(10_000);
  eq(withStart(sel, 9_990), { startMs: 10_000 - MIN_SELECTION_MS, endMs: 10_000 });
  eq(withEnd({ startMs: 1_000, endMs: 5_000 }, 0, 10_000), {
    startMs: 1_000,
    endMs: 1_000 + MIN_SELECTION_MS,
  });
  eq(ringtoneSelection(10_000), { startMs: 0, endMs: 10_000 });
  eq(ringtoneSelection(60_000), { startMs: 0, endMs: 30_000 });
  eq(xToMs(50, 100, 10_000), 5_000);
  eq(xToMs(150, 100, 10_000), 10_000);
});

// --- video to mp3 --------------------------------------------------------

check('mp3 args drop video and encode with lame', () => {
  eq(buildMp3Args('/in.mp4', '/out.mp3', '192').slice(5), [
    '-vn',
    '-sn',
    '-dn',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '192k',
    '/out.mp3',
  ]);
  eq(
    formatFFmpegError(1, 'Output file does not contain any stream'),
    'This video does not have an audio track to export.',
  );
  eq(formatFFmpegError(1, 'x\nboom\n'), 'FFmpeg failed: boom');
  eq(formatFFmpegError(7, ''), 'FFmpeg failed (code 7).');
});

console.log(`\n${passed} checks passed`);
