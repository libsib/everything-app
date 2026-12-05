/**
 * Self-checks for the pure FFmpeg arg builders (the repo has no test runner).
 * Run: bun run --cwd packages/media test
 * Exits non-zero on the first failure.
 */
import {
  availableFormats,
  buildConvertArgs,
  buildMergeArgs,
  buildMergeFilter,
  crossfadeAllowed,
  encoderArgs,
  encoderProbeSaysAvailable,
  formatFFmpegError,
  mergedDurationSec,
  outputName,
  parseDurationMs,
  toLocalPath,
  type EncodeOptions,
} from '../src/ffmpeg/audio-convert';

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

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function eq<T>(actual: T, expected: T) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  assert(a === b, `expected ${b}\n     got      ${a}`);
}

function throws(fn: () => unknown) {
  try {
    fn();
  } catch {
    return;
  }
  throw new Error('expected an error, got success');
}

const mp3: EncodeOptions = { format: 'mp3', bitrate: '192', mono: false };

check('toLocalPath decodes file:// and rejects content://', () => {
  eq(toLocalPath('file:///data/a%20b.mp3'), '/data/a b.mp3');
  eq(toLocalPath('/data/x.wav'), '/data/x.wav');
  throws(() => toLocalPath('content://media/1'));
});

check('convert to mp3 maps first audio stream and keeps tags', () => {
  eq(buildConvertArgs('/in.flac', '/out.mp3', mp3), [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-i',
    '/in.flac',
    '-map',
    '0:a:0',
    '-map_metadata',
    '0',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '192k',
    '/out.mp3',
  ]);
});

check('m4a uses aac + faststart, mono adds -ac 1', () => {
  eq(encoderArgs({ format: 'm4a', bitrate: '128', mono: true }), [
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-ac',
    '1',
    '-movflags',
    '+faststart',
  ]);
});

check('wav is pcm_s16le without a bitrate', () => {
  eq(encoderArgs({ format: 'wav', bitrate: '320', mono: false }), ['-c:a', 'pcm_s16le']);
});

check('ogg uses the detected encoder, opus forces 48 kHz', () => {
  eq(encoderArgs({ format: 'ogg', bitrate: '128', mono: false, oggCodec: 'libvorbis' }), [
    '-c:a',
    'libvorbis',
    '-b:a',
    '128k',
    // libvorbis rejects high bitrates at low rates (e.g. a 22 kHz WAV), so resample to 44.1.
    '-ar',
    '44100',
  ]);
  eq(encoderArgs({ format: 'ogg', bitrate: '64', mono: false, oggCodec: 'libopus' }), [
    '-c:a',
    'libopus',
    '-b:a',
    '64k',
    '-ar',
    '48000',
  ]);
  throws(() => encoderArgs({ format: 'ogg', bitrate: '64', mono: false, oggCodec: null }));
});

check('availableFormats hides ogg without an encoder', () => {
  eq(availableFormats(null), ['mp3', 'm4a', 'wav']);
  eq(availableFormats('libopus'), ['mp3', 'm4a', 'wav', 'ogg']);
});

check('merge filter normalises every input then concats', () => {
  eq(
    buildMergeFilter(3, mp3, 0),
    [
      '[0:a:0]aresample=44100,aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[a0]',
      '[1:a:0]aresample=44100,aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[a1]',
      '[2:a:0]aresample=44100,aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[a2]',
      '[a0][a1][a2]concat=n=3:v=0:a=1[out]',
    ].join(';'),
  );
  throws(() => buildMergeFilter(1, mp3, 0));
});

check('merge filter chains acrossfade, mono layout', () => {
  const f = buildMergeFilter(3, { ...mp3, mono: true }, 2);
  assert(f.includes('channel_layouts=mono[a0]'), f);
  assert(f.includes('[a0][a1]acrossfade=d=2:c1=tri:c2=tri[x1]'), f);
  assert(f.endsWith('[x1][a2]acrossfade=d=2:c1=tri:c2=tri[out]'), f);
  assert(!f.includes('concat'), f);
});

check('merge args: inputs, filter, map, no tags, encoder, output', () => {
  const args = buildMergeArgs(['/a.mp3', '/b.wav'], '/o.m4a', { ...mp3, format: 'm4a' }, 0);
  eq(args.slice(0, 7), ['-hide_banner', '-nostdin', '-y', '-i', '/a.mp3', '-i', '/b.wav']);
  eq(args[7], '-filter_complex');
  eq(args.slice(9, 13), ['-map', '[out]', '-map_metadata', '-1']);
  eq(args[args.length - 1], '/o.m4a');
  assert(args.includes('aac'), 'aac encoder');
});

check('crossfade guard and merged duration', () => {
  assert(crossfadeAllowed([0, 0], 0), 'no fade always ok');
  assert(!crossfadeAllowed([5000, 0], 1), 'unknown duration blocks fade');
  assert(!crossfadeAllowed([5000, 3000], 2), 'too short blocks fade');
  assert(crossfadeAllowed([5000, 4100], 2), 'long enough');
  eq(mergedDurationSec([10_000, 20_000], 0), 30);
  eq(mergedDurationSec([10_000, 20_000, 5_000], 2), 31);
  eq(mergedDurationSec([10_000, 0], 0), 0);
});

check('parseDurationMs reads the FFmpeg header', () => {
  const log = [
    "Input #0, mp3, from '/x.mp3':",
    '  Duration: 00:03:21.45, start: 0.025057, bitrate: 192 kb/s',
    '  Stream #0:0: Audio: mp3, 44100 Hz, stereo, fltp, 192 kb/s',
    'At least one output file must be specified',
  ].join('\n');
  eq(parseDurationMs(log), 201_450);
  eq(parseDurationMs('  Duration: N/A, bitrate: N/A'), 0);
  eq(parseDurationMs(''), 0);
});

check('encoder probe', () => {
  assert(
    !encoderProbeSaysAvailable("Codec 'libvorbis' is not recognized by FFmpeg."),
    'unknown encoder',
  );
  assert(
    encoderProbeSaysAvailable('Encoder libopus [libopus Opus]:\n  General capabilities'),
    'ok',
  );
  assert(!encoderProbeSaysAvailable(''), 'empty log');
});

check('output names and errors', () => {
  eq(outputName('song.flac', 'mp3'), 'song.mp3');
  eq(outputName('intro.wav', 'ogg', '-merged'), 'intro-merged.ogg');
  eq(outputName('noext', 'wav'), 'noext.wav');
  eq(
    formatFFmpegError(1, "Stream map '0:a:0' matches no streams."),
    'This file has no audio track.',
  );
  eq(
    formatFFmpegError(1, 'foo\nInvalid data found when processing input\n'),
    'FFmpeg failed: Invalid data found when processing input',
  );
  eq(formatFFmpegError(3, ''), 'FFmpeg failed (code 3).');
});

console.log(`\n${passed} checks passed`);
