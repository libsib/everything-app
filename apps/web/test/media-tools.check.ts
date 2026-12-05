/**
 * The FFmpeg tools' pure glue: virtual paths, size limits, progress, and each tool's plan
 * (which package builder it calls, with which /in and /out paths, names and types).
 * Run: bun run --cwd apps/web test
 */
import { DEFAULT_OPTIONS } from '@everything/media/ffmpeg/video-crop';
import { AUDIO_PRESETS } from '@everything/media/audio/compress';
import { PRESETS } from '@everything/media/video/compress';

import {
  checkInputSize,
  errorFromLog,
  inputName,
  inputPath,
  isMp4Family,
  MAX_BYTES,
  mountFiles,
  outputPath,
  progressFraction,
  safeExt,
  WARN_BYTES,
} from '../src/lib/ffmpeg/paths';
import { toOutput } from '../src/lib/ffmpeg/types';
import { planAudioCompress } from '../src/tools/audio-compress/lib/plan';
import { planConvert, planMerge } from '../src/tools/audio-convert/lib/plan';
import { planCut } from '../src/tools/audio-cut/lib/plan';
import { planVideoCompress } from '../src/tools/video-compress/lib/plan';
import { planCrop } from '../src/tools/video-crop/lib/plan';
import { planFrame } from '../src/tools/video-frame/lib/plan';
import { gifClipSec, planGif } from '../src/tools/video-gif/lib/plan';
import { planVideoMerge, readClips } from '../src/tools/video-merge/lib/plan';
import { planSpeed } from '../src/tools/video-speed/lib/plan';
import { planMp3 } from '../src/tools/video-to-mp3/lib/plan';
import { planTrim } from '../src/tools/video-trim/lib/plan';

let passed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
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
const argsOf = (run: { args: (log: string) => string[] | { args: string[] } }, log = '') => {
  const built = run.args(log);
  return Array.isArray(built) ? built : built.args;
};
const after = (args: string[], flag: string) => args[args.indexOf(flag) + 1];

const video = new File([new Uint8Array(10)], 'My Holiday (1).MP4', { type: 'video/mp4' });
const webm = new File([new Uint8Array(10)], 'clip.webm', { type: 'video/webm' });
const song = new File([new Uint8Array(10)], 'song.flac', { type: 'audio/flac' });

// --- paths
check('virtual input names keep only a safe extension', () => {
  eq(
    [inputName(0, 'My Holiday (1).MP4'), inputName(3, 'noext'), inputName(1, 'a.we ird')],
    ['0.mp4', '3', '1'],
  );
  eq([safeExt('.hidden'), safeExt('a.tar.gz'), safeExt('x.toolongext')], ['', 'gz', '']);
  eq(inputPath(2, 'b.mov'), '/in/2.mov');
  eq([outputPath('.mp4'), outputPath('gif')], ['/out/result.mp4', '/out/result.gif']);
  const m = mountFiles([video, webm]);
  eq(m.paths, ['/in/0.mp4', '/in/1.webm']);
  eq(m.inputs[1].data === webm, true);
  eq([isMp4Family('a.MOV'), isMp4Family('a.webm')], [true, false]);
});
check('size limits: ok, warn above 200 MB, refuse above 1 GB', () => {
  eq(checkInputSize(WARN_BYTES).kind, 'ok');
  eq(checkInputSize(WARN_BYTES + 1).kind, 'warn');
  eq(checkInputSize(MAX_BYTES + 1).kind, 'refuse');
});
check('progress uses output time over the expected length, capped below 100%', () => {
  eq(progressFraction({ progress: 0.9, time: 1_500_000 }, 3), 0.5);
  eq(progressFraction({ progress: 5, time: 9_000_000 }, 3), 0.99);
  eq(progressFraction({ progress: 0.25, time: 0 }), 0.25);
  eq(progressFraction({ progress: -1, time: 0 }), null);
});
check('error messages from the log', () => {
  eq(
    errorFromLog(1, ["Stream map '0:a:0' matches no streams."]).startsWith(
      'This file doesn’t have',
    ),
    true,
  );
  eq(
    errorFromLog(1, ['/in/0.mp4: Invalid data found when processing input']).startsWith(
      'FFmpeg couldn’t read',
    ),
    true,
  );
  eq(errorFromLog(1, ['something odd', 'Aborted()']), 'FFmpeg failed: something odd');
  eq(errorFromLog(7, []), 'FFmpeg failed (code 7).');
});

// --- plans
check('trim: copy keeps the container, exact goes to MP4', () => {
  const copy = planTrim(webm, { startSec: 1, endSec: 3, includeAudio: true, mode: 'copy' });
  eq(
    [copy.name, copy.mime, copy.run.output, copy.run.durationSec],
    ['clip-clip.webm', 'video/webm', '/out/result.webm', 2],
  );
  const a = argsOf(copy.run);
  eq([after(a, '-i'), a[a.length - 1], after(a, '-c')], ['/in/0.webm', '/out/result.webm', 'copy']);
  const exact = planTrim(video, { startSec: 0, endSec: 1, includeAudio: false, mode: 'exact' });
  eq([exact.name, after(argsOf(exact.run), '-c:v')], ['My Holiday (1)-clip.mp4', 'libx264']);
});
check('gif: name, palette filter, clip cut at the end', () => {
  const p = planGif(video, { startSec: 1, durationSec: 2, width: 320, fps: 10 });
  eq([p.name, p.mime, p.run.output], ['My Holiday (1).gif', 'image/gif', '/out/result.gif']);
  eq(after(argsOf(p.run), '-vf').includes('palettegen'), true);
  eq([gifClipSec(0, 3, 10_000), gifClipSec(9_000, 3, 10_000), gifClipSec(0, 3, 0)], [3, 1, 3]);
});
check('video to mp3', () => {
  const p = planMp3(video, '320', 4);
  eq(
    [p.name, p.mime, after(argsOf(p.run), '-b:a'), after(argsOf(p.run), '-i')],
    ['My Holiday (1).mp3', 'audio/mpeg', '320k', '/in/0.mp4'],
  );
  eq(
    p.run.formatError?.(1, 'Output file #0 does not contain any stream'),
    'This video does not have an audio track to export.',
  );
});
const opts = { format: 'ogg', bitrate: '128', mono: false, oggCodec: 'libvorbis' } as const;
check('audio convert: OGG uses the wasm build’s libvorbis', () => {
  const p = planConvert(song, opts);
  eq([p.name, p.mime, after(argsOf(p.run), '-c:a')], ['song.ogg', 'audio/ogg', 'libvorbis']);
});
const PROBE = `Input #0, flac, from '/in/0.flac':
  Duration: 00:00:05.00, start: 0.000000, bitrate: 900 kb/s
  Stream #0:0: Audio: flac, 44100 Hz, stereo, s16
Input #1, mp3, from '/in/1.mp3':
  Duration: 00:00:03.00, start: 0.000000, bitrate: 128 kb/s
  Stream #1:0: Audio: mp3, 44100 Hz, stereo, fltp, 128 kb/s`;
check('audio merge: probe gives the total length and guards the crossfade', () => {
  const files = [song, new File([new Uint8Array(1)], 'b.mp3')];
  const p = planMerge(files, { ...opts, format: 'mp3' }, 1);
  const built = p.run.args(PROBE) as { args: string[]; durationSec?: number };
  eq([p.run.probe, built.durationSec, p.name], [true, 7, 'song-merged.mp3']);
  eq(
    built.args.filter((x) => x.startsWith('/in/')),
    ['/in/0.flac', '/in/1.mp3'],
  );
  let message = '';
  try {
    planMerge(files, { ...opts, format: 'mp3' }, 2).run.args(PROBE);
  } catch (e) {
    message = (e as Error).message;
  }
  eq(message, 'Every file must be longer than 4 s for a 2 s crossfade.');
});
check('audio cut: copy keeps the container, fades re-encode', () => {
  const p = planCut(new File([new Uint8Array(1)], 'a.mp3'), {
    startSec: 1,
    lengthSec: 2,
    fadeInSec: 0,
    fadeOutSec: 0,
    format: 'copy',
    bitrate: '128',
  });
  eq([p.name, after(argsOf(p.run), '-c:a')], ['a-cut.mp3', 'copy']);
  const f = planCut(song, {
    startSec: 0,
    lengthSec: 4,
    fadeInSec: 1.5,
    fadeOutSec: 1.5,
    format: 'm4a',
    bitrate: '192',
  });
  eq(
    [f.name, after(argsOf(f.run), '-af')],
    ['song-cut.m4a', 'afade=t=in:st=0:d=1.500,afade=t=out:st=2.500:d=1.500'],
  );
});
check('speed: probe decides the audio track; 1× copy only for MP4 family', () => {
  const noAudio = "Input #0, mov, from '/in/0.mp4':\n  Stream #0:0: Video: h264, yuv420p, 320x240";
  const p = planSpeed(video, { speed: 1, mute: true, reverse: false }, 4000);
  eq(
    [p.run.probe, p.name, after(argsOf(p.run, noAudio), '-c:v')],
    [true, 'My Holiday (1)-muted.mp4', 'copy'],
  );
  eq(
    after(argsOf(planSpeed(webm, { speed: 1, mute: true, reverse: false }).run, noAudio), '-c:v'),
    'libx264',
  );
  const fast = planSpeed(video, { speed: 2, mute: false, reverse: false }, 4000);
  eq(fast.run.durationSec, 2);
  eq(argsOf(fast.run, noAudio).includes('-an'), true);
  eq(
    argsOf(fast.run, `${noAudio}\n  Stream #0:1: Audio: aac, 48000 Hz`).includes('atempo=2.0'),
    false,
  );
  eq(after(argsOf(fast.run, `${noAudio}\n  Stream #0:1: Audio: aac, 48000 Hz`), '-af'), 'atempo=2');
});
check('crop: plan from the displayed size, audio copied only from MP4 family', () => {
  const p = planCrop(video, { width: 1920, height: 1080 }, DEFAULT_OPTIONS);
  eq([p.frame.output, p.name], [{ width: 606, height: 1078 }, 'My Holiday (1)-crop-9x16.mp4']);
  eq(after(argsOf(p.run), '-c:a'), 'copy');
  eq(
    after(argsOf(planCrop(webm, { width: 640, height: 360 }, DEFAULT_OPTIONS).run), '-c:a'),
    'aac',
  );
});
check('frame: name has the time, output type matches', () => {
  const p = planFrame(video, 1500, 'png');
  eq(
    [p.name, p.mime, p.run.output],
    ['My Holiday (1)-frame-1500ms.png', 'image/png', '/out/result.png'],
  );
  eq(after(argsOf(p.run), '-ss'), '1.500');
  // JPEG: FFmpeg writes PNG (the wasm mjpeg encoder crashes); the page re-encodes it.
  const j = planFrame(video, 0, 'jpeg');
  eq(
    [j.name, j.mime, j.run.output, after(argsOf(j.run), '-c:v')],
    ['My Holiday (1)-frame-0ms.jpg', 'image/jpeg', '/out/result.png', 'png'],
  );
});
const CLIPS = `Input #0, mov,mp4, from '/in/0.mp4':
  Duration: 00:00:04.00, start: 0.000000, bitrate: 100 kb/s
  Stream #0:0[0x1](und): Video: h264 (High), yuv420p(progressive), 1920x1080, 25 fps
  Stream #0:1[0x2](und): Audio: aac (LC), 44100 Hz, stereo, fltp
Input #1, matroska,webm, from '/in/1.webm':
  Duration: 00:00:02.50, start: 0.000000, bitrate: 100 kb/s
  Stream #1:0: Video: vp8, yuv420p(tv, progressive), 640x480, 30 fps`;
check('video merge: reads every clip, caps "match" at 1080p for the browser', () => {
  const files = [video, webm];
  const clips = readClips(CLIPS, files, ['/in/0.mp4', '/in/1.webm']);
  eq(
    clips.map((c) => [c.hasAudio, c.durationSec, c.width]),
    [
      [true, 4, 1920],
      [false, 2.5, 640],
    ],
  );
  const p = planVideoMerge(files, 'match', true);
  const built = p.run.args(CLIPS) as { args: string[]; durationSec?: number };
  eq(built.durationSec, 6.5);
  eq(after(built.args, '-filter_complex').includes('scale=1920:1080'), true);
  eq(after(built.args, '-filter_complex').includes('anullsrc'), true);
  eq(p.name, 'My Holiday (1)-merged.mp4');
  let message = '';
  try {
    planVideoMerge([video, song], '720', true).run.args(
      `${CLIPS.split('Input #1')[0]}Input #1, flac, from '/in/1.flac':\n  Stream #1:0: Audio: flac`,
    );
  } catch (e) {
    message = (e as Error).message;
  }
  eq(message, '“song.flac” isn’t a video FFmpeg can read.');
});
check('compress: presets map to the package builders', () => {
  const v = planVideoCompress(video, PRESETS[0], 10);
  eq([v.name, after(argsOf(v.run), '-b:v')], ['My Holiday (1)-compressed.mp4', '900k']);
  const a = planAudioCompress(song, AUDIO_PRESETS[2]);
  eq([a.name, a.mime, after(argsOf(a.run), '-b:a')], ['song-compressed.m4a', 'audio/mp4', '192k']);
});
check('toOutput wraps bytes with the planned name and type', () => {
  const out = toOutput({ name: 'x.gif', mime: 'image/gif' }, new Uint8Array([1, 2, 3]));
  eq([out.name, out.blob.type, out.blob.size], ['x.gif', 'image/gif', 3]);
});

console.log(`media tools: ${passed} checks passed`);
