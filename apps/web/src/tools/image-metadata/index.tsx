import { sensitiveFields, type GpsInfo } from '@everything/media/image/exif';
import {
  formatCoords,
  osmUrl,
  toSections,
  type Section,
} from '@everything/media/image/exif-format';
import { formatBytes } from '@everything/shared';
import { useEffect, useState } from 'react';

import { Icon } from '../../components/Icon';
import { ImageResults } from '../../components/image/ImageResults';
import { BusyCard } from '../../components/pdf-preview/JobCards';
import { BlobImage } from '../../components/pdf-preview/BlobImage';
import { Button, Card, ErrorNote, FileDrop, fileKey, Note } from '../../components/ui';
import { IMAGE_ACCEPT, plural } from '../../lib/imageFiles';
import { useWorkerTask } from '../../lib/useWorkerTask';
import { HEAD_BYTES, KIND_LABEL, photoInfo, type PhotoInfo } from './lib/info';
import type { CleanJob, CleanResult } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'image-metadata' });

type Read = { file: File; info: PhotoInfo };

/** Reads the first bytes of each file for its EXIF (cheap, so it runs on the page). */
function usePhotoInfos(files: readonly File[]): Read[] | null {
  const [state, setState] = useState<{ files: readonly File[]; reads: Read[] } | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all(
      files.map(async (file) => ({
        file,
        info: photoInfo(new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer())),
      })),
    ).then((reads) => {
      if (live) setState({ files, reads });
    });
    return () => {
      live = false;
    };
  }, [files]);
  return state?.files === files ? state.reads : null;
}

export default function ImageMetadataTool() {
  const [files, setFiles] = useState<File[]>([]);
  const reads = usePhotoInfos(files);
  const task = useWorkerTask<CleanJob, CleanResult, number>(createWorker);
  const { busy, status } = task;

  const withLocation = reads?.filter((r) => r.info.exif.gps).length ?? 0;
  const result = status.state === 'done' ? status.result : null;
  const leftover = result
    ? result.files.flatMap((f, i) =>
        result.checks[i].leftover.length
          ? [`${f.name}: ${result.checks[i].leftover.join(', ')}`]
          : [],
      )
    : [];
  const allLossless = result?.checks.every((c) => c.lossless) ?? false;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        See the hidden data a photo carries (camera, date and where it was taken) and remove it
        before sharing.
      </p>

      <FileDrop
        files={files}
        onChange={(next) => {
          setFiles(next);
          task.reset();
        }}
        accept={IMAGE_ACCEPT}
        multiple
        disabled={busy}
        label="Drop photos"
        hint="JPEG photos carry the most metadata"
      />

      {reads && reads.length > 1 ? (
        <p
          className={`font-semibold ${withLocation ? 'text-red-600 dark:text-red-400' : 'text-zinc-700 dark:text-zinc-300'}`}
        >
          {withLocation
            ? `${withLocation} of ${plural(reads.length, 'photo')} reveal a location`
            : `None of ${plural(reads.length, 'photo')} reveal a location`}
        </p>
      ) : null}

      {reads?.map((r) => (
        <PhotoCard key={fileKey(r.file)} file={r.file} info={r.info} />
      ))}

      {files.length > 0 ? (
        busy ? (
          <BusyCard
            label="Removing…"
            value={status.state === 'running' ? status.progress : null}
            onCancel={task.cancel}
          />
        ) : (
          <Button block icon="eraser" onClick={() => void task.run({ files })}>
            {files.length === 1
              ? 'Remove all hidden data'
              : `Remove hidden data from ${plural(files.length, 'photo')}`}
          </Button>
        )
      ) : null}

      {result ? (
        <ImageResults
          title={`Cleaned ${plural(result.files.length, 'photo')}`}
          subtitle={
            allLossless
              ? 'Camera, date and location removed; the image itself is untouched'
              : 'Saved without camera, date or location data'
          }
          result={result}
        >
          {leftover.length === 0 ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              <Icon name="check" size={18} /> No hidden data left
            </p>
          ) : (
            <ErrorNote>Still found in {leftover.join('; ')}</ErrorNote>
          )}
        </ImageResults>
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}

function PhotoCard({ file, info }: { file: File; info: PhotoInfo }) {
  const { exif } = info;
  const sections = toSections(exif);
  const other = sections.find((s) => s.title === 'Other');
  const summary = [
    KIND_LABEL[info.kind],
    exif.pixelWidth && exif.pixelHeight ? `${exif.pixelWidth}×${exif.pixelHeight}` : '',
    formatBytes(file.size),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card>
      <div className="flex items-center gap-3">
        <BlobImage
          blob={file}
          alt=""
          className="size-14 shrink-0 rounded-lg border border-zinc-200 bg-zinc-50 object-cover dark:border-zinc-800 dark:bg-zinc-900"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium" title={file.name}>
            {file.name}
          </p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{summary}</p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
            exif.gps
              ? 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'
              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
          }`}
        >
          <Icon name={exif.gps ? 'map-marker-outline' : 'map-marker-off-outline'} size={14} />
          {exif.gps ? 'Location' : 'No location'}
        </span>
      </div>

      {sections
        .filter((s) => s !== other)
        .map((s) => (
          <InfoSection key={s.title} section={s} />
        ))}
      {exif.gps ? <LocationSection gps={exif.gps} /> : null}
      {other ? <InfoSection section={other} /> : null}

      {info.kind !== 'jpeg' ? (
        <Note>Detailed info is read only from JPEG photos.</Note>
      ) : sensitiveFields(exif).length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          No hidden data found in this photo.
        </p>
      ) : null}
    </Card>
  );
}

function InfoSection({ section }: { section: Section }) {
  return (
    <div className="flex flex-col gap-1">
      <h4 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
        {section.title}
      </h4>
      <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-4 gap-y-0.5 text-sm">
        {section.rows.map((r) => (
          <div key={r.label} className="contents">
            <dt className="text-zinc-500 dark:text-zinc-400">{r.label}</dt>
            <dd className="break-words">{r.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function LocationSection({ gps }: { gps: GpsInfo }) {
  return (
    <div className="flex flex-col gap-1">
      <h4 className="text-xs font-semibold tracking-wide text-red-600 uppercase dark:text-red-400">
        Location
      </h4>
      <p className="text-sm">
        {formatCoords(gps)}
        {gps.altitude !== undefined ? ` · ${Math.round(gps.altitude)} m` : ''}
      </p>
      <a
        href={osmUrl(gps)}
        target="_blank"
        rel="noreferrer noopener"
        className="inline-flex w-fit items-center gap-1 text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400"
      >
        <Icon name="open-in-new" size={16} />
        Show on map (OpenStreetMap)
      </a>
    </div>
  );
}
