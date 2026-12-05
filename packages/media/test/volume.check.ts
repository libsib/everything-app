/**
 * Self-checks for the volume booster / normalizer FFmpeg builders (ffmpeg/volume).
 * Run: bun run --cwd packages/media test
 * Exits non-zero on the first failure.
 */
import {
  audioChannelLayout,
  audioSampleRate,
  buildMeasureArgs,
  buildVolumeArgs,
  buildVolumeFilter,
  clampGainDb,
  detectMediaKind,
  fadeOutSkipped,
  formatGain,
  formatVolumeError,
  isNoop,
  loudnessTarget,
  loudnormFilter,
  parseLoudnormJson,
  shouldRetryWithFallback,
  toLocalPath,
  volumeOutput,
  volumeOutputName,
  type VolumeOptions,
} from '../src/ffmpeg/volume';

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
function ok(v: unknown, msg = 'expected truthy') {
  if (!v) throw new Error(msg);
}

const GAIN: VolumeOptions = {
  mode: 'gain',
  gainDb: 6,
  target: 'voice',
  fadeInSec: 0,
  fadeOutSec: 0,
};
const NORM: VolumeOptions = { ...GAIN, mode: 'normalize' };

// A real loudnorm pass-1 log tail (ffmpeg.wasm 0.12 / FFmpeg 5.1).
const MEASURE_LOG = `size=N/A time=00:00:05.00 bitrate=N/A speed=92.7x
video:0kB audio:1875kB subtitle:0kB other streams:0kB global headers:0kB muxing overhead: unknown
[Parsed_loudnorm_0 @ 0xe019d0]
{
\t"input_i" : "-42.25",
\t"input_tp" : "-38.49",
\t"input_lra" : "0.00",
\t"input_thresh" : "-52.25",
\t"output_i" : "-15.95",
\t"output_tp" : "-12.25",
\t"output_lra" : "0.00",
\t"output_thresh" : "-25.95",
\t"normalization_type" : "dynamic",
\t"target_offset" : "-0.05"
}`;

const HEADER = `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from '/in/0.mp4':
  Duration: 00:00:05.00, start: 0.000000, bitrate: 228 kb/s
  Stream #0:0[0x1](und): Video: h264 (High), yuv420p(progressive), 320x240, 153 kb/s, 25 fps (default)
  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 44100 Hz, mono, fltp, 67 kb/s (default)
At least one output file must be specified`;

check('gain is clamped to ±20 dB in 0.5 dB steps', () => {
  eq(clampGainDb(30), 20);
  eq(clampGainDb(-25), -20);
  eq(clampGainDb(3.3), 3.5);
  eq(clampGainDb(Number.NaN), 0);
  eq(formatGain(6), '+6 dB');
  eq(formatGain(-3), '−3 dB');
  eq(formatGain(0), '0 dB');
});

check('noop only for 0 dB gain without fades', () => {
  ok(isNoop({ ...GAIN, gainDb: 0 }));
  ok(!isNoop({ ...GAIN, gainDb: 0, fadeInSec: 1 }));
  ok(!isNoop({ ...NORM, gainDb: 0 }));
  ok(!isNoop(GAIN));
});

check('media kind from MIME, then extension', () => {
  eq(detectMediaKind('x', 'video/mp4'), 'video');
  eq(detectMediaKind('x', 'audio/mpeg'), 'audio');
  eq(detectMediaKind('clip.MOV'), 'video');
  eq(detectMediaKind('song.flac'), 'audio');
  eq(detectMediaKind('notes.txt'), null);
});

check('output keeps the input format where it can', () => {
  eq(volumeOutput('a.mp3', 'audio').ext, 'mp3');
  eq(volumeOutput('a.mp3', 'audio').audioArgs, ['-c:a', 'libmp3lame', '-b:a', '192k']);
  eq(volumeOutput('a.WAV', 'audio').audioArgs, ['-c:a', 'pcm_s16le']);
  eq(volumeOutput('a.flac', 'audio').ext, 'flac');
  eq(volumeOutput('a.m4b', 'audio').ext, 'm4a');
  eq(volumeOutput('a.opus', 'audio').sampleRate, 48000);
  eq(volumeOutput('a.wma', 'audio').ext, 'm4a');
  eq(volumeOutput('v.mov', 'video').ext, 'mov');
  eq(volumeOutput('v.webm', 'video').audioArgs[1], 'libopus');
  eq(volumeOutput('v.flv', 'video').ext, 'mkv');
  eq(volumeOutput('a.mp3', 'audio', true).ext, 'm4a');
  eq(volumeOutput('v.mp4', 'video', true).ext, 'mkv');
});

check('output names say what happened', () => {
  const out = volumeOutput('talk.final.mp3', 'audio');
  eq(volumeOutputName('talk.final.mp3', GAIN, out), 'talk.final-louder.mp3');
  eq(volumeOutputName('talk.final.mp3', { ...GAIN, gainDb: -4 }, out), 'talk.final-quieter.mp3');
  eq(volumeOutputName('talk.final.mp3', NORM, out), 'talk.final-normalized.mp3');
  eq(volumeOutputName('.mp3', { ...GAIN, gainDb: 0, fadeInSec: 2 }, out), '.mp3-faded.mp3');
});

check('header facts: sample rate and channel layout (plain string parsing)', () => {
  eq(audioSampleRate(HEADER), 44100);
  eq(audioChannelLayout(HEADER), 'mono');
  eq(audioSampleRate('no streams'), 0);
  eq(
    audioChannelLayout('  Stream #0:0: Audio: flac, 96000 Hz, 5.1(side), s32 (24 bit)'),
    '5.1(side)',
  );
  eq(audioChannelLayout('  Stream #0:0: Audio: pcm_s16le, 48000 Hz, 3 channels, s16'), '');
  eq(audioSampleRate('  Stream #0:0: Video: h264, 1 Hz'), 0);
});

check('loudnorm JSON is parsed from the end of the log', () => {
  eq(parseLoudnormJson(MEASURE_LOG), {
    inputI: -42.25,
    inputTp: -38.49,
    inputLra: 0,
    inputThresh: -52.25,
    targetOffset: -0.05,
  });
});

check('missing, cut off, broken or silent measurements give null', () => {
  eq(parseLoudnormJson(''), null);
  eq(parseLoudnormJson('Stream mapping: no json here'), null);
  eq(parseLoudnormJson(MEASURE_LOG.slice(0, MEASURE_LOG.indexOf('"output_i"'))), null);
  eq(parseLoudnormJson(MEASURE_LOG.slice(MEASURE_LOG.indexOf('"input_i"'))), null);
  eq(parseLoudnormJson(MEASURE_LOG.replace('"-42.25"', '"-inf"')), null);
  eq(parseLoudnormJson('{ "input_i" : [1, 2 }'), null);
});

check('parsing a huge hostile log stays fast', () => {
  const junk = '{'.repeat(200_000) + '"input_i"' + ' : '.repeat(100_000);
  const t0 = performance.now();
  eq(parseLoudnormJson(junk), null);
  ok(performance.now() - t0 < 500, 'took too long');
});

check('loudnorm filter: single pass and measured second pass', () => {
  const voice = loudnessTarget('voice');
  eq(loudnormFilter(voice), 'loudnorm=I=-16:TP=-1.5:LRA=11');
  const m = parseLoudnormJson(MEASURE_LOG);
  ok(m);
  eq(
    loudnormFilter(voice, m ?? undefined),
    'loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=-42.25:measured_TP=-38.49:measured_LRA=0' +
      ':measured_thresh=-52.25:offset=-0.05:linear=true',
  );
  eq(loudnessTarget('music').i, -14);
});

check('measure pass prints JSON to a null output', () => {
  const args = buildMeasureArgs('/in/0.mp4', loudnessTarget('voice'));
  ok(args.includes('loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json'));
  eq(args.slice(-3), ['-f', 'null', '-']);
  ok(args.includes('0:a:0'));
});

check('gain filter: boost is limited, cut is not', () => {
  eq(buildVolumeFilter(GAIN), 'volume=6dB,alimiter=limit=0.891:level=false');
  eq(buildVolumeFilter({ ...GAIN, gainDb: -6 }), 'volume=-6dB');
  eq(buildVolumeFilter({ ...GAIN, gainDb: 0 }), '');
});

check('normalize filter resamples back and pins the layout', () => {
  eq(
    buildVolumeFilter(NORM, { sampleRate: 44100, channelLayout: 'mono' }),
    'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100,aformat=channel_layouts=mono',
  );
  eq(
    buildVolumeFilter(NORM),
    'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo',
  );
  ok(buildVolumeFilter(NORM, { sampleRate: 44100, outputRate: 48000 }).includes('aresample=48000'));
});

check('fades: in always, out only with a known, long enough duration', () => {
  const o = { ...GAIN, gainDb: 0, fadeInSec: 2, fadeOutSec: 3 };
  eq(buildVolumeFilter(o, { durationSec: 10 }), 'afade=t=in:st=0:d=2,afade=t=out:st=7:d=3');
  eq(buildVolumeFilter(o), 'afade=t=in:st=0:d=2');
  ok(fadeOutSkipped(o, undefined));
  ok(fadeOutSkipped(o, 2));
  ok(!fadeOutSkipped(o, 10));
  eq(buildVolumeFilter(o, { durationSec: 10.333 }).endsWith('st=7.33:d=3'), true);
});

check('opus output resamples to 48 kHz in gain mode', () => {
  const args = buildVolumeArgs('/a.opus', '/o.opus', GAIN, volumeOutput('a.opus', 'audio'), {
    sampleRate: 44100,
  });
  ok(args.join(' ').includes('alimiter=limit=0.891:level=false,aresample=48000'));
});

check('audio command: first audio track only, codec, output last', () => {
  eq(buildVolumeArgs('/in/0.mp3', '/out/result.mp3', GAIN, volumeOutput('a.mp3', 'audio')), [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-i',
    '/in/0.mp3',
    '-map',
    '0:a:0',
    '-vn',
    '-map_metadata',
    '0',
    '-af',
    'volume=6dB,alimiter=limit=0.891:level=false',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '192k',
    '/out/result.mp3',
  ]);
});

check('video command copies the video stream and re-encodes audio', () => {
  const args = buildVolumeArgs(
    '/in/0.mp4',
    '/out/result.mp4',
    NORM,
    volumeOutput('v.mp4', 'video'),
    {
      durationSec: 5,
      sampleRate: 44100,
      channelLayout: 'mono',
    },
  );
  const s = args.join(' ');
  ok(s.includes('-map 0:v:0? -map 0:a:0 -c:v copy'));
  ok(s.includes('-c:a aac -b:a 192k -movflags +faststart /out/result.mp4'));
  ok(!s.includes('-vn'));
});

check('errors and retry hints', () => {
  eq(
    formatVolumeError(1, "Stream map '0:a:0' matches no streams."),
    'This file has no sound track to change.',
  );
  eq(
    formatVolumeError(1, 'Unknown encoder libvorbis'),
    'This format can’t be written by the bundled FFmpeg.',
  );
  eq(formatVolumeError(1, 'a\nlast line\n'), 'FFmpeg failed: last line');
  eq(formatVolumeError(3, ''), 'FFmpeg failed (code 3).');
  ok(shouldRetryWithFallback('Unknown encoder libopus'));
  ok(!shouldRetryWithFallback('Invalid data found when processing input'));
});

check('local paths', () => {
  eq(toLocalPath('file:///data/a%20b.mp3'), '/data/a b.mp3');
  let threw = false;
  try {
    toLocalPath('content://x');
  } catch {
    threw = true;
  }
  ok(threw);
});

console.log(`\nvolume: ${passed} checks passed`);
