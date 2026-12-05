import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { pushRecentId, togglePinnedId } from '@everything/shared';

import {
  DEFAULT_APP_PREFS,
  loadAppPrefs,
  RECENT_TOOLS_LIMIT,
  updateAppPrefs,
  type AppPrefs,
  type HistoryMaxDays,
  type HistoryMaxMb,
  type ThemeMode,
} from './store';

type AppPrefsContextValue = {
  prefs: AppPrefs;
  loaded: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  togglePinnedTool: (toolId: string) => void;
  isPinned: (toolId: string) => boolean;
  recordRecentTool: (toolId: string) => void;
  clearRecentTools: () => void;
  setHistoryMaxDays: (days: HistoryMaxDays) => void;
  setHistoryMaxMb: (mb: HistoryMaxMb) => void;
};

const AppPrefsContext = createContext<AppPrefsContextValue | null>(null);

/** Provides persisted app preferences and optimistic update actions across the app. */
export function AppPrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<AppPrefs>(DEFAULT_APP_PREFS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void loadAppPrefs().then((stored) => {
      if (!active) return;
      setPrefs(stored);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const applyUpdate = useCallback((updater: (current: AppPrefs) => AppPrefs) => {
    setPrefs((prev) => updater(prev));
    void updateAppPrefs(updater);
  }, []);

  const setThemeMode = useCallback(
    (themeMode: ThemeMode) => applyUpdate((prev) => ({ ...prev, themeMode })),
    [applyUpdate],
  );

  const togglePinnedTool = useCallback(
    (toolId: string) =>
      applyUpdate((prev) => ({
        ...prev,
        pinnedToolIds: togglePinnedId(prev.pinnedToolIds, toolId),
      })),
    [applyUpdate],
  );

  const isPinned = useCallback(
    (toolId: string) => prefs.pinnedToolIds.includes(toolId),
    [prefs.pinnedToolIds],
  );

  const recordRecentTool = useCallback(
    (toolId: string) =>
      applyUpdate((prev) => ({
        ...prev,
        recentToolIds: pushRecentId(prev.recentToolIds, toolId, RECENT_TOOLS_LIMIT),
      })),
    [applyUpdate],
  );

  const clearRecentTools = useCallback(
    () => applyUpdate((prev) => ({ ...prev, recentToolIds: [] })),
    [applyUpdate],
  );

  const setHistoryMaxDays = useCallback(
    (historyMaxDays: HistoryMaxDays) => applyUpdate((prev) => ({ ...prev, historyMaxDays })),
    [applyUpdate],
  );

  const setHistoryMaxMb = useCallback(
    (historyMaxMb: HistoryMaxMb) => applyUpdate((prev) => ({ ...prev, historyMaxMb })),
    [applyUpdate],
  );

  return (
    <AppPrefsContext.Provider
      value={{
        prefs,
        loaded,
        setThemeMode,
        togglePinnedTool,
        isPinned,
        recordRecentTool,
        clearRecentTools,
        setHistoryMaxDays,
        setHistoryMaxMb,
      }}
    >
      {children}
    </AppPrefsContext.Provider>
  );
}

/** Reads the app preferences context. Must be used inside `<AppPrefsProvider>`. */
export function useAppPrefs(): AppPrefsContextValue {
  const ctx = useContext(AppPrefsContext);
  if (!ctx) {
    throw new Error('useAppPrefs must be used inside AppPrefsProvider');
  }
  return ctx;
}

/**
 * Reads the persisted theme override if mounted inside `<AppPrefsProvider>`,
 * safely falling back to `'system'` outside the provider.
 */
export function useThemeModeOverride(): ThemeMode {
  return useContext(AppPrefsContext)?.prefs.themeMode ?? 'system';
}
