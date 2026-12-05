/**
 * Self-checks for the FFmpeg builders added for the website (ffmpeg.wasm): trim, frame,
 * merge, compress, GIF and the probe-log readers. Also pins the merge frame maths the app's
 * Media3 merge uses (moved here from apps/mobile).
 * Run: bun run --cwd packages/media test
 */
import {
  buildAudioCompressArgs,
  buildVideoCompressArgs,
  longEdgeScale,
} from '../src/ffmpeg/compress';
import { buildFrameArgs, frameName } from '../src/ffmpeg/frame';
import { buildVideoMergeArgs, buildVideoMergeFilter } from '../src/ffmpeg/merge';
import {
  buildInfoArgs,
  hasAudioStream,
  hasVideoStream,
  parseDurationMs,
  splitInputs,
} from '../src/ffmpeg/probe';
import { buildTrimArgs, clipLengthSec, trimTarget } from '../src/ffmpeg/trim';
import { buildSpeedArgs } from '../src/ffmpeg/video-speed';
import { AUDIO_PRESETS } from '../src/audio/compress';
import { PRESETS } from '../src/video/compress';
import { buildGifArgs, gifFilter } from '../src/video/gif';
import { even, MAX_CLIPS, MIN_CLIPS, outputSize } from '../src/video/merge';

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
const after = (args: string[], flag: string) => args[args.indexOf(flag) + 1];

// --- trim
check('trim copy: input seek, stream copy, keeps audio, faststart for mp4', () => {
  eq(
    buildTrimArgs('/in/0.mp4', '/out/clip.mp4', {
      startSec: 1.5,
      endSec: 4,
      includeAudio: true,
      mode: 'copy',
    }),
    [
      '-hide_banner',
      '-nostdin',
      '-y',
      '-ss',
      '1.500',
      '-i',
      '/in/0.mp4',
      '-t',
      '2.500',
      '-map',
      '0:v:0',
      '-map',
      '0:a:0?',
      '-c',
      'copy',
      '-avoid_negative_ts',
      'make_zero',
      '-sn',
      '-dn',
      '-movflags',
      '+faststart',
      '/out/clip.mp4',
    ],
  );
});
check('trim exact without audio re-encodes H.264 and drops audio', () => {
  const a = buildTrimArgs('/in/0.webm', '/out/clip.mp4', {
    startSec: 0,
    endSec: 2,
    includeAudio: false,
    mode: 'exact',
  });
  eq(after(a, '-c:v'), 'libx264');
  eq(a.includes('-an') && !a.includes('0:a:0?') && !a.includes('-c:a'), true);
});
check('trim webm copy keeps webm and skips movflags', () => {
  eq(trimTarget('a.WEBM', 'copy').ext, '.webm');
  eq(trimTarget('a.webm', 'exact').ext, '.mp4');
  eq(trimTarget('noext', 'copy').ext, '.mp4');
  const a = buildTrimArgs('/in/0.webm', '/out/c.webm', {
    startSec: 0,
    endSec: 1,
    includeAudio: true,
    mode: 'copy',
  });
  eq(a.includes('-movflags'), false);
});
check('trim refuses an empty range', () => {
  eq(clipLengthSec({ startSec: 3, endSec: 2 }), 0);
  throwsWith(
    () => buildTrimArgs('a', 'b', { startSec: 2, endSec: 2, includeAudio: true, mode: 'copy' }),
    'Pick a longer clip.',
  );
});

// --- frame
check('frame jpeg: accurate seek, one frame, mjpeg q2', () => {
  const a = buildFrameArgs('/in/0.mp4', '/out/f.jpg', 1.2345, 'jpeg');
  eq(after(a, '-ss'), '1.234');
  eq(after(a, '-frames:v'), '1');
  eq(after(a, '-c:v'), 'mjpeg');
  eq(after(a, '-q:v'), '2');
  eq(a[a.length - 1], '/out/f.jpg');
});
check('frame png and names', () => {
  eq(after(buildFrameArgs('/in/0.mp4', '/out/f.png', -1, 'png'), '-c:v'), 'png');
  eq(after(buildFrameArgs('/in/0.mp4', '/out/f.png', -1, 'png'), '-ss'), '0.000');
  eq(frameName('clip', 1234.6, 'jpeg'), 'clip-frame-1235ms.jpg');
  eq(frameName('', 0, 'png'), 'video-frame-0ms.png');
});

// --- merge frame maths (used by the app too)
check('merge outputSize matches the app', () => {
  eq(outputSize({ width: 1920, height: 1080 }, 'match'), { width: 1920, height: 1080 });
  eq(outputSize({ width: 1080, height: 1920 }, '720'), { width: 720, height: 1280 });
  eq(outputSize({ width: 7680, height: 4320 }, 'match'), { width: 3840, height: 2160 });
  eq(outputSize(undefined, 'match'), { width: 1280, height: 720 });
  eq(outputSize({ width: 3840, height: 2160 }, 'match', 1920), { width: 1920, height: 1080 });
  eq([even(3), even(1), MIN_CLIPS, MAX_CLIPS], [4, 2, 2, 20]);
});

// --- merge args
const clips = [
  { path: '/in/0.mp4', hasAudio: true, durationSec: 2 },
  { path: '/in/1.mov', hasAudio: false, durationSec: 3.5 },
];
check('merge filter: fit + pad each clip, silence for a silent clip, concat a=1', () => {
  eq(
    buildVideoMergeFilter(clips, { width: 1280, height: 720, keepAudio: true }),
    [
      '[0:v:0]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30,format=yuv420p[v0]',
      '[0:a:0]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad,atrim=0:2.000,asetpts=PTS-STARTPTS[a0]',
      '[1:v:0]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30,format=yuv420p[v1]',
      'anullsrc=channel_layout=stereo:sample_rate=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,atrim=0:3.500[a1]',
      '[v0][a0][v1][a1]concat=n=2:v=1:a=1[vout][aout]',
    ].join(';'),
  );
});
check('merge without audio maps video only', () => {
  const a = buildVideoMergeArgs(clips, '/out/m.mp4', {
    width: 720,
    height: 1280,
    keepAudio: false,
  });
  eq(after(a, '-filter_complex').endsWith('[v0][v1]concat=n=2:v=1:a=0[vout]'), true);
  eq(a.includes('[aout]'), false);
  eq(a.includes('-an'), true);
  eq(a.filter((x) => x === '-i').length, 2);
});
check('merge needs two clips', () => {
  throwsWith(
    () => buildVideoMergeFilter(clips.slice(0, 1), { width: 2, height: 2, keepAudio: true }),
    'Need at least 2 clips to merge.',
  );
});

// --- compress
check('video compress: long-edge cap, preset bitrate, metadata stripped', () => {
  const balanced = PRESETS.find((p) => p.id === 'balanced')!;
  const a = buildVideoCompressArgs('/in/0.mp4', '/out/c.mp4', balanced);
  eq(after(a, '-vf'), `${longEdgeScale(1280)},format=yuv420p`);
  eq(
    longEdgeScale(1280),
    "scale='if(gte(iw,ih),trunc(min(iw,1280)/2)*2,-2)':'if(gte(iw,ih),-2,trunc(min(ih,1280)/2)*2)'",
  );
  eq([after(a, '-b:v'), after(a, '-maxrate'), after(a, '-bufsize')], ['2000k', '3000k', '4000k']);
  eq(after(a, '-map_metadata'), '-1');
});
check('audio compress: AAC at the preset bitrate', () => {
  const a = buildAudioCompressArgs('/in/0.mp3', '/out/a.m4a', AUDIO_PRESETS[0]);
  eq([after(a, '-map'), after(a, '-c:a'), after(a, '-b:a')], ['0:a:0', 'aac', '64k']);
});

// --- gif (same filter as the app's VideoGifModule.kt)
check('gif filter matches the native module, with its clamps', () => {
  eq(
    gifFilter(480, 10),
    'fps=10,scale=480:-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
  );
  eq(gifFilter(5000, 99).startsWith('fps=30,scale=1080:'), true);
  const a = buildGifArgs('/in/0.mp4', '/out/a.gif', {
    startSec: 1,
    durationSec: 3,
    width: 320,
    fps: 15,
  });
  eq([after(a, '-ss'), after(a, '-t'), after(a, '-loop')], ['1.000', '3.000', '0']);
  throwsWith(
    () => buildGifArgs('a', 'b', { startSec: 0, durationSec: 0, width: 320, fps: 10 }),
    'Pick a longer clip.',
  );
});

// --- video speed: the web can turn off the 1× stream copy (app default unchanged)
check('speed 1× copies by default and re-encodes with allowCopy false', () => {
  const base = { speed: 1, mute: true, reverse: false } as const;
  eq(after(buildSpeedArgs('/in/0.mp4', '/out/s.mp4', base), '-c:v'), 'copy');
  const enc = buildSpeedArgs('/in/0.webm', '/out/s.mp4', { ...base, allowCopy: false });
  eq([after(enc, '-c:v'), enc.includes('-an'), enc.includes('-vf')], ['libx264', true, false]);
  const withAudio = buildSpeedArgs('/in/0.webm', '/out/s.mp4', {
    ...base,
    mute: false,
    allowCopy: false,
  });
  eq([after(withAudio, '-c:a'), withAudio.includes('-af')], ['aac', false]);
});

// --- probe log
const LOG = `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from '/in/0.mp4':
  Duration: 00:00:03.03, start: 0.000000, bitrate: 1046 kb/s
  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 640x360, 900 kb/s, 30 fps
  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, stereo, fltp, 128 kb/s
Input #1, mp3, from '/in/1.mp3':
  Duration: 00:01:00.00, start: 0.025057, bitrate: 128 kb/s
  Stream #1:0: Audio: mp3, 44100 Hz, stereo, fltp, 128 kb/s
  Stream #1:1: Video: mjpeg (Baseline), yuvj420p(pc), 500x500, 90k tbr, 90k tbn (attached pic)
At least one output file must be specified`;
check('probe: per-input split, streams and duration', () => {
  eq(buildInfoArgs(['/in/0.mp4', '/in/1.mp3']), [
    '-hide_banner',
    '-nostdin',
    '-i',
    '/in/0.mp4',
    '-i',
    '/in/1.mp3',
  ]);
  const [a, b, c] = splitInputs(LOG, 3);
  eq([hasAudioStream(a), hasVideoStream(a), parseDurationMs(a)], [true, true, 3030]);
  eq([hasAudioStream(b), hasVideoStream(b), parseDurationMs(b)], [true, false, 60000]);
  eq(c, '');
  eq(hasAudioStream('Stream #0:0: Video: vp9, yuv420p, 320x240'), false);
});

console.log(`\nweb builders: ${passed} checks passed`);
