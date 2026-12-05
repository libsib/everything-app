import { File, Paths } from 'expo-file-system';

export type ThemeMode = 'system' | 'light' | 'dark';
export type HistoryMaxDays = 0 | 7 | 30;
export type HistoryMaxMb = 0 | 100 | 500;

export type AppPrefs = {
  themeMode: ThemeMode;
  pinnedToolIds: string[];
  recentToolIds: string[];
  historyMaxDays: HistoryMaxDays;
  historyMaxMb: HistoryMaxMb;
};

export const RECENT_TOOLS_LIMIT = 6;

export const DEFAULT_APP_PREFS: AppPrefs = {
  themeMode: 'system',
  pinnedToolIds: [],
  recentToolIds: [],
  historyMaxDays: 30,
  historyMaxMb: 500,
};

function prefsFile(): File {
  return new File(Paths.document, 'app-prefs.json');
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string' && v.length > 0);
}

function dedupeStrings(items: readonly string[]): string[] {
  return [...new Set(items)];
}

/** Normalizes arbitrary JSON into a valid AppPrefs object with safe defaults. */
export function parseAppPrefs(raw: unknown): AppPrefs {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_APP_PREFS };
  }
  const obj = raw as Record<string, unknown>;

  const themeMode: ThemeMode =
    obj.themeMode === 'light' || obj.themeMode === 'dark' || obj.themeMode === 'system'
      ? obj.themeMode
      : DEFAULT_APP_PREFS.themeMode;

  const pinnedToolIds = isStringArray(obj.pinnedToolIds) ? dedupeStrings(obj.pinnedToolIds) : [];
  const recentToolIds = isStringArray(obj.recentToolIds)
    ? dedupeStrings(obj.recentToolIds).slice(0, RECENT_TOOLS_LIMIT)
    : [];

  const historyMaxDays: HistoryMaxDays =
    obj.historyMaxDays === 0 || obj.historyMaxDays === 7 || obj.historyMaxDays === 30
      ? obj.historyMaxDays
      : DEFAULT_APP_PREFS.historyMaxDays;

  const historyMaxMb: HistoryMaxMb =
    obj.historyMaxMb === 0 || obj.historyMaxMb === 100 || obj.historyMaxMb === 500
      ? obj.historyMaxMb
      : DEFAULT_APP_PREFS.historyMaxMb;

  return {
    themeMode,
    pinnedToolIds,
    recentToolIds,
    historyMaxDays,
    historyMaxMb,
  };
}

// Serialize file reads/writes so concurrent pref updates never race.
let queue: Promise<void> = Promise.resolve();

function serialized<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

async function readPrefsFile(): Promise<AppPrefs> {
  try {
    const file = prefsFile();
    if (!file.exists) return { ...DEFAULT_APP_PREFS };
    return parseAppPrefs(JSON.parse(await file.text()));
  } catch {
    return { ...DEFAULT_APP_PREFS };
  }
}

async function writePrefsFile(prefs: AppPrefs): Promise<void> {
  try {
    await prefsFile().write(JSON.stringify(prefs));
  } catch {
    // Ignore storage write failures so UI remains responsive.
  }
}

/** Loads persisted app preferences (never throws). */
export function loadAppPrefs(): Promise<AppPrefs> {
  return serialized(readPrefsFile);
}

/** Persists the given preferences object (never throws). */
export function saveAppPrefs(prefs: AppPrefs): Promise<void> {
  return serialized(() => writePrefsFile(prefs));
}

/** Atomically updates persisted preferences via the serialized queue. */
export function updateAppPrefs(updater: (current: AppPrefs) => AppPrefs): Promise<AppPrefs> {
  return serialized(async () => {
    const current = await readPrefsFile();
    const next = parseAppPrefs(updater(current));
    await writePrefsFile(next);
    return next;
  });
}
