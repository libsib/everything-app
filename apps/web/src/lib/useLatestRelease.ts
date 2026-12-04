import { useEffect, useState } from 'react';

import { LATEST_RELEASE_API } from './site';

export type LatestRelease = { version: string; apkUrl: string };

type GitHubRelease = {
  tag_name?: string;
  assets?: { name?: string; browser_download_url?: string }[];
};

// One request per page load, shared by every download button.
let pending: Promise<LatestRelease | null> | undefined;

function fetchLatestRelease(): Promise<LatestRelease | null> {
  pending ??= fetch(LATEST_RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } })
    .then(async (res) => {
      if (!res.ok) return null; // e.g. 403 when rate limited
      const release = (await res.json()) as GitHubRelease;
      const apk = release.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));
      if (!release.tag_name || !apk?.browser_download_url) return null;
      return { version: release.tag_name, apkUrl: apk.browser_download_url };
    })
    .catch(() => null);
  return pending;
}

/** The latest GitHub release with an APK, or null while loading or on any error. */
export function useLatestRelease(): LatestRelease | null {
  const [release, setRelease] = useState<LatestRelease | null>(null);
  useEffect(() => {
    let active = true;
    fetchLatestRelease().then((r) => {
      if (active) setRelease(r);
    });
    return () => {
      active = false;
    };
  }, []);
  return release;
}
