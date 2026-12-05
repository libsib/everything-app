import { RELEASES_URL } from '../lib/site';
import { useLatestRelease } from '../lib/useLatestRelease';
import { Icon } from './Icon';
import { buttonClass } from './ui/buttonStyles';

/**
 * "Download for Android". Links the latest release page; once the GitHub API answers,
 * it links the .apk directly and shows the version. Any API error keeps the plain link.
 */
export function DownloadButton() {
  const release = useLatestRelease();
  return (
    <div className="flex flex-col items-start gap-1.5">
      <a href={release?.apkUrl ?? RELEASES_URL} className={buttonClass('primary')}>
        <Icon name="android" size={18} />
        Download for Android
      </a>
      <span className="text-xs text-zinc-500 dark:text-zinc-400">
        {release ? `${release.version} · APK from ` : 'Free APK from '}
        <a
          href={RELEASES_URL}
          className="underline underline-offset-2 hover:text-zinc-900 dark:hover:text-white"
        >
          GitHub Releases
        </a>
      </span>
    </div>
  );
}
