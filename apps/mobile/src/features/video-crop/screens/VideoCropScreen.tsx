import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';

import {
  deleteFile,
  parseSharedFiles,
  pickVideo,
  pickVideoFile,
  saveVideoToGallery,
  toPickedVideo,
  usePreviewPlayer,
  VIDEO_MIME,
  type OutputFile,
  type PickedVideo,
} from '@/core/media';
import {
  Button,
  Card,
  OutputCard,
  ProgressBar,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import {
  ASPECT_PRESETS,
  cropsAway,
  planFrame,
  previewLayout,
  type AspectPreset,
  type CropPosition,
  type FitMode,
  type PadBackground,
  type Rotation,
  type Size,
} from '@everything/media/ffmpeg/video-crop';
import { formatBytes, formatDuration } from '@everything/shared';

import { FramePreview } from '../components/FramePreview';
import { CROP_SUPPORTED, probeDisplaySize, processVideoCrop } from '../lib/engine';
import { manifest } from '../manifest';

const KEEP_AWAKE_TAG = 'video-crop';

type Job =
  | { status: 'idle' }
  | { status: 'running'; progress: number }
  | { status: 'done'; file: OutputFile; output: Size }
  | { status: 'error'; message: string };

const FIT_OPTIONS = [
  { value: 'crop', label: 'Crop to fill' },
  { value: 'pad', label: 'Fit with bars' },
] as const satisfies readonly { value: FitMode; label: string }[];

const BACKGROUNDS = [
  { value: 'blur', label: 'Blurred' },
  { value: 'black', label: 'Black' },
  { value: 'white', label: 'White' },
] as const satisfies readonly { value: PadBackground; label: string }[];

const RESOLUTIONS = [
  { value: '1080', label: '1080p', hint: 'Best quality' },
  { value: '720', label: '720p', hint: 'Smaller file' },
] as const;

type ResolutionValue = (typeof RESOLUTIONS)[number]['value'];

const ROTATION_OPTIONS = [
  { value: '0', label: 'None' },
  { value: '270', label: '90° left' },
  { value: '90', label: '90° right' },
  { value: '180', label: '180°' },
] as const;

type RotationValue = (typeof ROTATION_OPTIONS)[number]['value'];

function positionOptions(axis: 'horizontal' | 'vertical') {
  return [
    { value: 'start', label: axis === 'horizontal' ? 'Left' : 'Top' },
    { value: 'center', label: 'Centre' },
    { value: 'end', label: axis === 'horizontal' ? 'Right' : 'Bottom' },
  ] as const satisfies readonly { value: CropPosition; label: string }[];
}

export function VideoCropScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [input, setInput] = useState<PickedVideo | null>(() => {
    const first = parseSharedFiles(shared)[0];
    return first ? toPickedVideo(first) : null;
  });
  const [probed, setProbed] = useState<{ uri: string; size: Size | null } | null>(null);
  const [aspect, setAspect] = useState<AspectPreset>('9:16');
  const [fit, setFit] = useState<FitMode>('crop');
  const [background, setBackground] = useState<PadBackground>('blur');
  const [position, setPosition] = useState<CropPosition>('center');
  const [rotation, setRotation] = useState<Rotation>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [resolution, setResolution] = useState<ResolutionValue>('1080');
  const [job, setJob] = useState<Job>({ status: 'idle' });
  const [savedUri, setSavedUri] = useState<string | null>(null);
  const [savingGallery, setSavingGallery] = useState(false);

  const cancelRef = useRef<(() => void) | null>(null);
  const outputUriRef = useRef<string | null>(null);

  const inputUri = input?.uri ?? null;
  const { player, durationMs: playerDurationMs } = usePreviewPlayer(inputUri);

  // Ask FFmpeg for the upright size: the preview player reports the coded (unrotated) size.
  useEffect(() => {
    if (!inputUri || !CROP_SUPPORTED) return;
    let active = true;
    probeDisplaySize(inputUri).then((size) => {
      if (active) setProbed({ uri: inputUri, size });
    });
    return () => {
      active = false;
    };
  }, [inputUri]);

  // Stop any active FFmpeg run when leaving the screen.
  useEffect(
    () => () => {
      cancelRef.current?.();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      if (outputUriRef.current) {
        deleteFile(outputUriRef.current);
        outputUriRef.current = null;
      }
    },
    [],
  );

  const busy = job.status === 'running';
  const probing = !!inputUri && CROP_SUPPORTED && probed?.uri !== inputUri;
  // Probe wins; the gallery picker's size is already upright on Android (it swaps for rotation).
  const displaySize: Size | null =
    probed?.uri === inputUri && probed.size
      ? probed.size
      : input && input.width > 0 && input.height > 0
        ? { width: input.width, height: input.height }
        : null;

  const options = {
    aspect,
    fit,
    background,
    position,
    rotation,
    flipH,
    flipV,
    maxShortSide: resolution === '720' ? (720 as const) : (1080 as const),
  };
  const plan = displaySize ? planFrame(displaySize, options) : null;
  const layout = plan ? previewLayout(plan) : null;
  const cropAxis = plan ? cropsAway(plan) : null;
  const durationMs = input && input.durationMs > 0 ? input.durationMs : playerDurationMs;
  const savedToGallery = job.status === 'done' && savedUri === job.file.uri;

  const discardOutput = () => {
    if (outputUriRef.current) {
      deleteFile(outputUriRef.current);
      outputUriRef.current = null;
    }
    setSavedUri(null);
  };

  const changed = <T,>(setter: (v: T) => void) => {
    return (v: T) => {
      setter(v);
      if (!busy) setJob({ status: 'idle' });
    };
  };

  const chooseFromGallery = async () => {
    const picked = await pickVideo();
    if (!picked) return;
    discardOutput();
    setInput(picked);
    setJob({ status: 'idle' });
  };

  const chooseFromFiles = async () => {
    const picked = await pickVideoFile();
    if (!picked) return;
    discardOutput();
    setInput({
      uri: picked.uri,
      name: picked.name,
      size: picked.size,
      durationMs: 0,
      width: 0,
      height: 0,
    });
    setJob({ status: 'idle' });
  };

  const start = async () => {
    if (!input || busy) return;
    player.pause();
    discardOutput();
    setJob({ status: 'running', progress: 0 });
    await activateKeepAwakeAsync(KEEP_AWAKE_TAG);

    const current = processVideoCrop(
      input.uri,
      input.name,
      durationMs,
      displaySize,
      options,
      (progress) => setJob((j) => (j.status === 'running' ? { status: 'running', progress } : j)),
    );
    cancelRef.current = current.cancel;

    try {
      const res = await current.result;
      outputUriRef.current = res.file.uri;
      setJob({ status: 'done', file: res.file, output: res.output });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setJob(/cancel/i.test(message) ? { status: 'idle' } : { status: 'error', message });
    } finally {
      cancelRef.current = null;
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    }
  };

  const onSaveGallery = async (uri: string) => {
    setSavingGallery(true);
    try {
      const ok = await saveVideoToGallery(uri);
      if (ok) setSavedUri(uri);
      else Alert.alert('Permission needed', 'Allow access to save videos to your gallery.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingGallery(false);
    }
  };

  const summary = plan
    ? [
        `${plan.source.width}×${plan.source.height} → ${plan.output.width}×${plan.output.height}`,
        aspect === 'original' ? null : fit === 'crop' ? 'Cropped' : 'Fitted with bars',
        rotation !== 0
          ? `Rotated ${rotation === 270 ? '90° left' : rotation === 90 ? '90° right' : '180°'}`
          : null,
        flipH ? 'Mirrored' : null,
        flipV ? 'Flipped' : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : probing
      ? 'Reading video size…'
      : 'Size unknown — it will be read when you export.';

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {!CROP_SUPPORTED && (
        <Card>
          <Text style={{ color: t.danger }}>
            Crop & rotate is only available on Android for now.
          </Text>
        </Card>
      )}

      {!input ? (
        <Card>
          <Text muted>
            Reframe a video for Reels, Status, Shorts or your feed: crop or fit it to 9:16, 1:1, 4:5
            or 16:9, rotate and flip. Everything stays on your phone.
          </Text>
          <Button label="From gallery" onPress={chooseFromGallery} disabled={busy} />
          <Button
            label="From files"
            variant="secondary"
            onPress={chooseFromFiles}
            disabled={busy}
          />
        </Card>
      ) : (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {input.name}
            </Text>
            <Text muted>
              {[
                input.size > 0 ? formatBytes(input.size) : null,
                displaySize ? `${displaySize.width}×${displaySize.height}` : null,
                durationMs > 0 ? formatDuration(durationMs) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </Card>

          <FramePreview
            player={player}
            layout={layout}
            rotation={rotation}
            flipH={flipH}
            flipV={flipV}
            background={background}
          />
          <Text variant="caption" muted>
            Tap to play or pause. The preview is approximate
            {fit === 'pad' && background === 'blur' && aspect !== 'original'
              ? '; bars become a blurred copy of the video'
              : ''}
            .
          </Text>

          <Text variant="heading">Aspect</Text>
          <Segmented
            options={ASPECT_PRESETS}
            value={aspect}
            onChange={changed(setAspect)}
            disabled={busy}
          />

          {aspect !== 'original' && (
            <>
              <Segmented
                options={FIT_OPTIONS}
                value={fit}
                onChange={changed(setFit)}
                disabled={busy}
              />
              {fit === 'crop' && cropAxis && (
                <Segmented
                  options={positionOptions(cropAxis)}
                  value={position}
                  onChange={changed(setPosition)}
                  disabled={busy}
                />
              )}
              {fit === 'pad' && (
                <Segmented
                  options={BACKGROUNDS}
                  value={background}
                  onChange={changed(setBackground)}
                  disabled={busy}
                />
              )}
            </>
          )}

          <Text variant="heading">Rotate & flip</Text>
          <Segmented
            options={ROTATION_OPTIONS}
            value={String(rotation) as RotationValue}
            onChange={changed((v: RotationValue) => setRotation(Number(v) as Rotation))}
            disabled={busy}
          />
          <Card>
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text>Flip horizontal</Text>
                <Text variant="caption" muted>
                  Mirror left and right.
                </Text>
              </View>
              <Switch
                value={flipH}
                onValueChange={changed(setFlipH)}
                disabled={busy}
                trackColor={{ true: t.accent, false: t.border }}
              />
            </View>
            <View style={[styles.divider, { backgroundColor: t.border }]} />
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text>Flip vertical</Text>
                <Text variant="caption" muted>
                  Mirror top and bottom.
                </Text>
              </View>
              <Switch
                value={flipV}
                onValueChange={changed(setFlipV)}
                disabled={busy}
                trackColor={{ true: t.accent, false: t.border }}
              />
            </View>
          </Card>

          <Text variant="heading">Resolution</Text>
          <Segmented
            options={RESOLUTIONS}
            value={resolution}
            onChange={changed(setResolution)}
            disabled={busy}
          />

          <Text variant="caption" muted>
            {summary}
          </Text>

          {busy ? (
            <Card>
              <Text>Processing… {Math.round(job.progress * 100)}%</Text>
              <ProgressBar progress={job.progress} />
              <Text variant="caption" muted>
                Keep the app open until it finishes.
              </Text>
              <Button label="Cancel" variant="danger" onPress={() => cancelRef.current?.()} />
            </Card>
          ) : (
            <Button
              label="Export video"
              icon="crop-rotate"
              onPress={start}
              disabled={!CROP_SUPPORTED || probing}
            />
          )}

          {job.status === 'done' && (
            <>
              <OutputCard
                title="Video ready"
                subtitle={[
                  `${job.output.width}×${job.output.height}`,
                  formatBytes(job.file.size),
                ].join(' · ')}
                files={[job.file]}
                mimeType={VIDEO_MIME}
              />
              <Button
                label={savedToGallery ? 'Saved to gallery' : 'Save to gallery'}
                variant="secondary"
                icon={savedToGallery ? 'check' : 'download-outline'}
                loading={savingGallery}
                disabled={savedToGallery}
                onPress={() => onSaveGallery(job.file.uri)}
              />
            </>
          )}

          {job.status === 'error' && (
            <Card>
              <Text style={{ color: t.danger }}>{job.message}</Text>
            </Card>
          )}

          {!busy && (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button label="From gallery" variant="secondary" onPress={chooseFromGallery} />
              </View>
              <View style={styles.flex}>
                <Button label="From files" variant="secondary" onPress={chooseFromFiles} />
              </View>
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
});
