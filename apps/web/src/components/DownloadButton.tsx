import { RELEASES_URL } from '../lib/site';
import { useLatestRelease } from '../lib/useLatestRelease';
import { Icon } from './Icon';

/**
 * "Download for Android". Links the latest release page; once the GitHub API answers,
 * it links the .apk directly and shows the version. Any API error keeps the plain link.
 */
export function DownloadButton() {
  const release = useLatestRelease();
  return (
    <div className="flex flex-col items-start gap-1.5">
      <a
        href={release?.apkUrl ?? RELEASES_URL}
        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
      >
        <Icon name="android" size={22} />
        Download for Android
      </a>
      <span className="text-xs text-zinc-500 dark:text-zinc-400">
        {release ? `${release.version} · APK from ` : 'Free APK from '}
        <a href={RELEASES_URL} className="underline hover:text-zinc-900 dark:hover:text-white">
          GitHub Releases
        </a>
      </span>
    </div>
  );
}
