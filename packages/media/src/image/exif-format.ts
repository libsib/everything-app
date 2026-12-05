import type { ExifInfo, GpsInfo } from './exif';

export type Row = { label: string; value: string };
export type Section = { title: string; rows: Row[] };

const round = (n: number, digits: number) => String(Number(n.toFixed(digits)));

function exposure(sec: number): string {
  return sec >= 1 ? `${round(sec, 1)} s` : `1/${Math.round(1 / sec)} s`;
}

/** "2024:05:06 07:08:09" → "2024-05-06 07:08:09" */
function exifDate(raw: string, offset?: string): string {
  const s = raw.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
  return offset ? `${s} (UTC${offset})` : s;
}

export function formatCoords({ latitude, longitude }: GpsInfo): string {
  const lat = `${Math.abs(latitude).toFixed(5)}° ${latitude < 0 ? 'S' : 'N'}`;
  const lng = `${Math.abs(longitude).toFixed(5)}° ${longitude < 0 ? 'W' : 'E'}`;
  return `${lat}, ${lng}`;
}

/** An OpenStreetMap link with a marker at the photo's location (for the web; apps use geo:). */
export function osmUrl({ latitude, longitude }: GpsInfo): string {
  const lat = latitude.toFixed(6);
  const lng = longitude.toFixed(6);
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
}

const ORIENTATION: Record<number, string> = {
  1: 'Normal',
  2: 'Mirrored',
  3: 'Rotated 180°',
  4: 'Mirrored, rotated 180°',
  5: 'Mirrored, rotated 90°',
  6: 'Rotated 90°',
  7: 'Mirrored, rotated 270°',
  8: 'Rotated 270°',
};

/** Groups the metadata into display sections; empty sections are omitted. */
export function toSections(exif: ExifInfo): Section[] {
  const row = (label: string, value: string | undefined): Row[] =>
    value ? [{ label, value }] : [];

  const sections: Section[] = [
    {
      title: 'Camera',
      rows: [
        ...row('Make', exif.make),
        ...row('Model', exif.model),
        ...row('Lens', exif.lensModel),
      ],
    },
    {
      title: 'Capture settings',
      rows: [
        ...row('Exposure', exif.exposureTime ? exposure(exif.exposureTime) : undefined),
        ...row('Aperture', exif.fNumber ? `f/${round(exif.fNumber, 1)}` : undefined),
        ...row('ISO', exif.iso ? String(exif.iso) : undefined),
        ...row('Focal length', exif.focalLength ? `${round(exif.focalLength, 1)} mm` : undefined),
      ],
    },
    {
      title: 'Date',
      rows: row(
        'Taken',
        exif.dateTimeOriginal
          ? exifDate(exif.dateTimeOriginal, exif.offsetTimeOriginal)
          : undefined,
      ),
    },
    {
      title: 'Other',
      rows: [
        ...row('Software', exif.software),
        ...row('Author', exif.artist),
        ...row('Copyright', exif.copyright),
        ...row(
          'Size',
          exif.pixelWidth && exif.pixelHeight
            ? `${exif.pixelWidth}×${exif.pixelHeight}`
            : undefined,
        ),
        ...row('Orientation', exif.orientation ? ORIENTATION[exif.orientation] : undefined),
      ],
    },
  ];
  return sections.filter((s) => s.rows.length > 0);
}
