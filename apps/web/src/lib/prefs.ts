import { pushRecentId, togglePinnedId } from '@everything/shared';
import { useCallback, useEffect, useState } from 'react';

import { browserStore } from './storage';

const PREFS_KEY = 'everything.web.prefs';
const PREFS_EVENT = 'everything:web-prefs';
const RECENT_LIMIT = 8;

export type WebPrefs = {
  pinnedToolIds: string[];
  recentToolIds: string[];
};

const DEFAULT_PREFS: WebPrefs = {
  pinnedToolIds: [],
  recentToolIds: [],
};

function sanitizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

function readPrefs(): WebPrefs {
  try {
    const raw = browserStore()?.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<WebPrefs>;
    return {
      pinnedToolIds: sanitizeStringList(parsed.pinnedToolIds),
      recentToolIds: sanitizeStringList(parsed.recentToolIds).slice(0, RECENT_LIMIT),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function writePrefs(prefs: WebPrefs): void {
  try {
    browserStore()?.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PREFS_EVENT));
  }
}

export function togglePinnedWebTool(toolId: string): void {
  const current = readPrefs();
  writePrefs({
    ...current,
    pinnedToolIds: togglePinnedId(current.pinnedToolIds, toolId),
  });
}

export function recordRecentWebTool(toolId: string): void {
  const current = readPrefs();
  writePrefs({
    ...current,
    recentToolIds: pushRecentId(current.recentToolIds, toolId, RECENT_LIMIT),
  });
}

export function clearRecentWebTools(): void {
  const current = readPrefs();
  writePrefs({ ...current, recentToolIds: [] });
}

export function useWebPrefs() {
  const [prefs, setPrefs] = useState<WebPrefs>(readPrefs);

  useEffect(() => {
    const sync = () => setPrefs(readPrefs());
    window.addEventListener(PREFS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PREFS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const isPinned = useCallback(
    (id: string) => prefs.pinnedToolIds.includes(id),
    [prefs.pinnedToolIds],
  );

  return {
    prefs,
    isPinned,
    togglePin: togglePinnedWebTool,
    recordRecent: recordRecentWebTool,
    clearRecents: clearRecentWebTools,
  };
}
