import { Segmented } from '../ui';
import { FONT_SIZES, type ReaderSettings, type ReaderTheme } from './useReaderSettings';

const SIZE_OPTIONS = FONT_SIZES.map((_, i) => ({
  value: String(i),
  label: ['XS', 'S', 'M', 'L', 'XL'][i],
}));

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'sepia', label: 'Sepia' },
] as const satisfies readonly { value: ReaderTheme; label: string }[];

type Props = {
  settings: ReaderSettings;
  onChange: (change: Partial<ReaderSettings>) => void;
  /** Show the light/dark/sepia choice (e-books). */
  themes?: boolean;
};

/** Text size and (for e-books) the reading theme. */
export function ReaderSettingsBar({ settings, onChange, themes }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <div className="flex w-full items-center gap-2 sm:w-64">
        <span className="shrink-0 text-sm text-zinc-600 dark:text-zinc-400">Text size</span>
        <Segmented
          label="Text size"
          options={SIZE_OPTIONS}
          value={String(settings.fontSize)}
          onChange={(v) => onChange({ fontSize: Number(v) })}
        />
      </div>
      {themes ? (
        <div className="flex w-full items-center gap-2 sm:w-64">
          <span className="shrink-0 text-sm text-zinc-600 dark:text-zinc-400">Theme</span>
          <Segmented
            label="Theme"
            options={THEMES}
            value={settings.theme}
            onChange={(theme) => onChange({ theme })}
          />
        </div>
      ) : null}
    </div>
  );
}
