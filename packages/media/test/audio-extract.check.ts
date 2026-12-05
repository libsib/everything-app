/**
 * Self-checks for Extract audio (copy AAC into M4A, else transcode; WAV) and the voice
 * recorder's shared logic (names, level meter, web recording format).
 * Run: bun run --cwd packages/media test
 */
import {
  AUDIO_EXTRACT_FORMATS,
  AUDIO_EXTRACT_OPTIONS,
  audioCodecOf,
  audioExtractMethod,
  audioExtractName,
  buildAudioExtractArgs,
  formatAudioExtractError,
  NO_AUDIO_MESSAGE,
} from '../src/ffmpeg/audio-extract';
import {
  cleanBaseName,
  defaultRecordingName,
  extensionForMime,
  meteringToLevel,
  pickRecordingFormat,
  RECORDING_QUALITIES,
  recordingQuality,
  samplesToDbfs,
  stripExtension,
  uniqueFileName,
} from '../src/audio/recording';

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
const after = (args: string[], flag: string) => args[args.indexOf(flag) + 1];

const header = (audio: string) =>
  [
    "Input #0, mov,mp4,m4a,3gp,3g2,mj2, from '/in/0.mp4':",
    '  Duration: 00:00:04.00, start: 0.000000, bitrate: 500 kb/s',
    '  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p, 320x240',
    audio,
  ].join('\n');

// --- audio extract
check('formats match the app', () => {
  eq(
    AUDIO_EXTRACT_OPTIONS.map((o) => o.value),
    ['m4a', 'wav'],
  );
  eq(AUDIO_EXTRACT_FORMATS.m4a, { mimeType: 'audio/mp4', ext: '.m4a' });
  eq(AUDIO_EXTRACT_FORMATS.wav, { mimeType: 'audio/wav', ext: '.wav' });
});

check('codec of the first audio stream from the probe log', () => {
  eq(
    audioCodecOf(header('  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz')),
    'aac',
  );
  eq(audioCodecOf(header('    Stream #0:1: Audio: opus, 48000 Hz, stereo, fltp')), 'opus');
  eq(audioCodecOf(header('    Stream #0:1: Audio: pcm_s16le, 44100 Hz')), 'pcm_s16le');
  eq(audioCodecOf(header('')), null);
  // A title tag that looks like a stream line doesn't count.
  eq(audioCodecOf('    title           : x: Audio: aac\n  Stream #0:0: Video: h264'), null);
});

check('M4A copies AAC losslessly', () => {
  const args = buildAudioExtractArgs('/in/0.mp4', '/out/result.m4a', 'm4a', 'aac');
  eq(args, [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-i',
    '/in/0.mp4',
    '-map',
    '0:a:0',
    '-vn',
    '-sn',
    '-dn',
    '-c:a',
    'copy',
    '-movflags',
    '+faststart',
    '/out/result.m4a',
  ]);
  eq(audioExtractMethod('m4a', 'aac'), 'copy');
});

check('M4A transcodes other codecs to AAC 192k; WAV is 16-bit PCM', () => {
  const opus = buildAudioExtractArgs('/in/0.webm', '/out/result.m4a', 'm4a', 'opus');
  eq([after(opus, '-c:a'), after(opus, '-b:a')], ['aac', '192k']);
  eq(audioExtractMethod('m4a', 'opus'), 'transcode');
  eq(audioExtractMethod('m4a', null), 'transcode');
  const wav = buildAudioExtractArgs('/in/0.mp4', '/out/result.wav', 'wav', 'aac');
  eq([after(wav, '-c:a'), wav.includes('-movflags')], ['pcm_s16le', false]);
  eq(audioExtractMethod('wav', 'aac'), 'transcode');
});

check('names and errors', () => {
  eq(audioExtractName('Holiday.final.MP4', 'm4a'), 'Holiday.final.m4a');
  eq(audioExtractName('.mp4', 'wav'), '.mp4.wav');
  eq(audioExtractName('clip', 'wav'), 'clip.wav');
  eq(formatAudioExtractError(1, 'Stream map 0:a:0 matches no streams.'), NO_AUDIO_MESSAGE);
  eq(formatAudioExtractError(1, 'oops\nInvalid data found'), 'FFmpeg failed: Invalid data found');
});

// --- recorder
check('recording qualities match the app', () => {
  eq(
    RECORDING_QUALITIES.map((q) => [q.id, q.channels, q.bitRate]),
    [
      ['voice', 1, 64000],
      ['standard', 1, 128000],
      ['high', 2, 128000],
    ],
  );
  eq(recordingQuality('high').label, 'High');
});

check('recording names', () => {
  eq(defaultRecordingName(new Date(2026, 11, 3, 14, 5)), 'Recording 2026-12-03 14-05');
  eq(cleanBaseName('  my/notes:*  today.m4a ', '.m4a'), 'my notes today');
  eq(cleanBaseName('..  .hidden'), 'hidden');
  eq(cleanBaseName('a\tb\u0001c'), 'a b c');
  eq(cleanBaseName('   '), '');
  eq(cleanBaseName('x'.repeat(100)).length, 80);
  eq(uniqueFileName('Memo', ['memo.webm', 'Memo (2).webm'], '.webm'), 'Memo (3).webm');
  eq(uniqueFileName('Memo', [], '.m4a'), 'Memo.m4a');
  eq(stripExtension('Recording 1.m4a'), 'Recording 1');
  eq(stripExtension('.webm'), '.webm');
});

check('cleanBaseName is linear on hostile input', () => {
  const start = performance.now();
  cleanBaseName(`${'. '.repeat(50_000)}x${' \t'.repeat(50_000)}`);
  if (performance.now() - start > 500) throw new Error('too slow');
});

check('level meter', () => {
  eq(meteringToLevel(-60), 0);
  eq(meteringToLevel(-30), 0.5);
  eq(meteringToLevel(0), 1);
  eq(meteringToLevel(undefined), 0);
  eq(samplesToDbfs([]), -Infinity);
  eq(samplesToDbfs([0, 0]), -Infinity);
  eq(Math.round(samplesToDbfs([1, -1, 1, -1])), 0);
  eq(Math.round(samplesToDbfs([0.1, -0.1])), -20);
});

check('web recording format: opus/webm, then mp4, then browser default', () => {
  eq(
    pickRecordingFormat(() => true),
    { mimeType: 'audio/webm;codecs=opus', ext: '.webm' },
  );
  eq(
    pickRecordingFormat((m) => m === 'audio/mp4'),
    { mimeType: 'audio/mp4', ext: '.m4a' },
  );
  eq(
    pickRecordingFormat(() => false),
    { mimeType: '', ext: '' },
  );
  eq(
    pickRecordingFormat(() => {
      throw new Error('nope');
    }),
    { mimeType: '', ext: '' },
  );
  eq(extensionForMime('audio/webm;codecs=opus'), '.webm');
  eq(extensionForMime('audio/mp4; codecs="mp4a.40.2"'), '.m4a');
  eq(extensionForMime('audio/ogg;codecs=opus'), '.ogg');
  eq(extensionForMime(''), '.webm');
});

console.log(`\n${passed} checks passed`);
