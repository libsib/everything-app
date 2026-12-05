/**
 * Pure glue of pdf-to-images, audio-extract and voice-recorder: export order, names and
 * zip; the FFmpeg plan; the recording clock, list and microphone messages.
 * Run: bun run --cwd apps/web test
 */
import { unzipSync } from 'fflate';

import { planAudioExtract } from '../src/tools/audio-extract/lib/plan';
import { exportPages, zipName, zipPageImages } from '../src/tools/pdf-to-images/lib/pages';
import {
  elapsedMs,
  pauseClock,
  resumeClock,
  startClock,
} from '../src/tools/voice-recorder/lib/clock';
import { micProblem, recorderSupport } from '../src/tools/voice-recorder/lib/mic';
import {
  displayName,
  newRecording,
  renamed,
  sortRecordings,
  type Recording,
} from '../src/tools/voice-recorder/lib/recordings';

let passed = 0;
async function check(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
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
async function rejects(p: Promise<unknown>, message: string) {
  try {
    await p;
  } catch (e) {
    eq(e instanceof Error ? e.message : String(e), message);
    return;
  }
  throw new Error('expected a rejection');
}
const argsOf = (run: { args: (log: string) => string[] | { args: string[] } }, log = '') => {
  const built = run.args(log);
  return Array.isArray(built) ? built : built.args;
};
const after = (args: string[], flag: string) => args[args.indexOf(flag) + 1];

// --- pdf-to-images
await check('pdf-to-images: pages in order, one at a time, with names and settings', async () => {
  const calls: string[] = [];
  const progress: string[] = [];
  let inFlight = 0;
  const images = await exportPages(
    'report',
    new Set([3, 0, 2]),
    4,
    { resolution: 'high', format: 'jpeg' },
    async (index, o) => {
      inFlight++;
      if (inFlight > 1) throw new Error('rendered two pages at once');
      calls.push(`${index}:${o.maxWidth}:${o.mime}:${o.quality}`);
      await new Promise((r) => setTimeout(r, 1));
      inFlight--;
      return new Blob([`page${index}`], { type: o.mime });
    },
    (done, total) => progress.push(`${done}/${total}`),
  );
  eq(calls, ['0:2400:image/jpeg:0.92', '2:2400:image/jpeg:0.92', '3:2400:image/jpeg:0.92']);
  eq(progress, ['0/3', '1/3', '2/3', '3/3']);
  eq(
    images.map((i) => [i.name, i.page]),
    [
      ['report-page-1.jpg', 0],
      ['report-page-3.jpg', 2],
      ['report-page-4.jpg', 3],
    ],
  );
});

await check('pdf-to-images: PNG has no quality; empty selection and cancel', async () => {
  const [png] = await exportPages(
    'a',
    [0],
    1,
    { resolution: 'standard', format: 'png' },
    async (_i, o) => {
      eq([o.maxWidth, o.mime, o.quality], [1200, 'image/png', undefined]);
      return new Blob(['x']);
    },
  );
  eq(png.name, 'a-page-1.png');
  await rejects(
    exportPages('a', [], 3, { resolution: 'standard', format: 'png' }, async () => new Blob()),
    'Select at least one page.',
  );
  const controller = new AbortController();
  let rendered = 0;
  const run = exportPages(
    'a',
    [0, 1, 2],
    3,
    { resolution: 'standard', format: 'jpeg' },
    async () => {
      rendered++;
      controller.abort();
      return new Blob(['x']);
    },
    undefined,
    controller.signal,
  );
  await run.then(
    () => {
      throw new Error('should have been cancelled');
    },
    () => {},
  );
  eq(rendered, 1);
});

await check('pdf-to-images: zip holds every image', async () => {
  const zip = await zipPageImages([
    { name: 'r-page-1.jpg', blob: new Blob(['one']), page: 0 },
    { name: 'r-page-2.jpg', blob: new Blob(['two']), page: 1 },
  ]);
  eq(zip.type, 'application/zip');
  const entries = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  eq(
    Object.entries(entries).map(([name, bytes]) => [name, new TextDecoder().decode(bytes)]),
    [
      ['r-page-1.jpg', 'one'],
      ['r-page-2.jpg', 'two'],
    ],
  );
  eq(zipName('report'), 'report-pages.zip');
});

// --- audio-extract
const video = new File([new Uint8Array(10)], 'My Holiday (1).MP4', { type: 'video/mp4' });
const header = (audio: string) =>
  `Input #0, mov,mp4, from '/in/0.mp4':\n  Duration: 00:00:05.50, start: 0.000000\n  Stream #0:0: Video: h264, yuv420p, 320x240\n${audio}`;

await check('audio-extract: probe, AAC copy into M4A, method reported', () => {
  const p = planAudioExtract(video, 'm4a', 4);
  eq(
    [p.run.probe, p.name, p.mime, p.run.output],
    [true, 'My Holiday (1).m4a', 'audio/mp4', '/out/result.m4a'],
  );
  eq(p.method(), null);
  const built = p.run.args(header('  Stream #0:1: Audio: aac (LC), 48000 Hz, stereo'));
  const args = Array.isArray(built) ? built : built.args;
  eq([after(args, '-i'), after(args, '-c:a')], ['/in/0.mp4', 'copy']);
  eq(p.method(), 'copy');
});

await check('audio-extract: other codecs transcode; WAV; duration from the probe', () => {
  const p = planAudioExtract(video, 'm4a');
  const built = p.run.args(header('  Stream #0:1: Audio: opus, 48000 Hz, stereo'));
  if (Array.isArray(built)) throw new Error('expected a duration');
  eq([after(built.args, '-c:a'), built.durationSec], ['aac', 5.5]);
  eq(p.method(), 'transcode');
  const w = planAudioExtract(video, 'wav');
  eq(
    [w.name, w.mime, after(argsOf(w.run, header('  Stream #0:1: Audio: aac')), '-c:a')],
    ['My Holiday (1).wav', 'audio/wav', 'pcm_s16le'],
  );
});

await check('audio-extract: a video without audio gives a clear error', () => {
  const p = planAudioExtract(video, 'm4a');
  let message = '';
  try {
    p.run.args(header(''));
  } catch (e) {
    message = (e as Error).message;
  }
  eq(message, 'This video has no audio track.');
});

// --- voice-recorder
await check('voice-recorder: clock stops while paused', () => {
  let c = startClock(1000);
  eq(elapsedMs(c, 3000), 2000);
  c = pauseClock(c, 3000);
  eq(elapsedMs(c, 9000), 2000);
  eq(pauseClock(c, 9500), c);
  c = resumeClock(c, 10_000);
  eq(elapsedMs(c, 10_500), 2500);
  eq(resumeClock(c, 11_000), c);
});

const rec = (over: Partial<Recording>): Recording => ({
  id: 'x',
  name: 'x.webm',
  ext: '.webm',
  blob: new Blob(),
  durationMs: 0,
  createdAt: 0,
  ...over,
});

await check('voice-recorder: names from the start time, deduped; newest first', () => {
  const startedAt = new Date(2026, 11, 5, 9, 30);
  const existing = [rec({ id: 'a', name: 'Recording 2026-12-05 09-30.webm', createdAt: 1 })];
  const r = newRecording(existing, {
    id: 'b',
    blob: new Blob(['x']),
    ext: '.webm',
    durationMs: 1234.4,
    startedAt,
  });
  eq(
    [r.name, r.durationMs, r.createdAt],
    ['Recording 2026-12-05 09-30 (2).webm', 1234, startedAt.getTime()],
  );
  eq(displayName(r), 'Recording 2026-12-05 09-30 (2)');
  eq(
    sortRecordings([existing[0], r]).map((x) => x.id),
    ['b', 'a'],
  );
});

await check('voice-recorder: rename cleans, keeps the extension, dedupes, rejects empty', () => {
  const list = [
    rec({ id: 'a', name: 'Memo.m4a', ext: '.m4a' }),
    rec({ id: 'b', name: 'Talk.m4a', ext: '.m4a' }),
  ];
  eq(renamed(list, 'b', ' memo.m4a ').name, 'memo (2).m4a');
  eq(renamed(list, 'a', 'Memo').name, 'Memo.m4a');
  eq(renamed(list, 'a', 'a/b:c').name, 'a b c.m4a');
  let message = '';
  try {
    renamed(list, 'a', ' ./ ');
  } catch (e) {
    message = (e as Error).message;
  }
  eq(message, 'Enter a name');
});

await check('voice-recorder: support and microphone errors', () => {
  eq(recorderSupport({ secureContext: true, getUserMedia: true, mediaRecorder: true }), null);
  eq(
    recorderSupport({ secureContext: false, getUserMedia: true, mediaRecorder: true })?.kind,
    'unsupported',
  );
  eq(
    recorderSupport({ secureContext: true, getUserMedia: true, mediaRecorder: false })?.kind,
    'unsupported',
  );
  eq(micProblem(new DOMException('no', 'NotAllowedError')).kind, 'denied');
  eq(
    micProblem(new DOMException('no', 'NotFoundError')).message,
    'No microphone was found. Connect one and try again.',
  );
  eq(micProblem(new Error('boom')).message, 'Could not record: boom');
  eq(micProblem(null).message, 'Could not start recording.');
});

console.log(`last-tools: ${passed} checks passed`);
