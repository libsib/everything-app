import { createFileRoute, Link } from '@tanstack/react-router';

export const Route = createFileRoute('/licenses')({
  component: LicensesPage,
});

type Component = {
  name: string;
  /** Package and version this site ships. */
  version: string;
  license: string;
  source: string;
  use: string;
};

/** The main open-source components in the website's browser tools. */
const COMPONENTS: readonly Component[] = [
  {
    name: 'pdf.js',
    version: 'pdfjs-dist 6.5.438',
    license: 'Apache-2.0',
    source: 'https://github.com/mozilla/pdf.js',
    use: 'Page previews and PDF to images',
  },
  {
    name: 'pdf-lib (Cantoo fork)',
    version: '@cantoo/pdf-lib 2.11.1',
    license: 'MIT',
    source: 'https://github.com/cantoo-scribe/pdf-lib',
    use: 'Creating and editing PDFs',
  },
  {
    name: 'fflate',
    version: 'fflate 0.8.3',
    license: 'MIT',
    source: 'https://github.com/101arrowz/fflate',
    use: 'Zip files; unpacking EPUB, Word and comic files',
  },
  {
    name: 'SheetJS Community Edition',
    version: 'xlsx 0.20.3',
    license: 'Apache-2.0',
    source: 'https://git.sheetjs.com/sheetjs/sheetjs',
    use: 'Reading spreadsheets (Excel, OpenDocument, CSV)',
  },
  {
    name: 'marked',
    version: 'marked 18.4.0',
    license: 'MIT',
    source: 'https://github.com/markedjs/marked',
    use: 'Reading Markdown',
  },
  {
    name: 'htmlparser2 and domhandler',
    version: 'htmlparser2 12.0.0, domhandler 6.0.1',
    license: 'MIT, BSD-2-Clause',
    source: 'https://github.com/fb55/htmlparser2',
    use: 'Reading the text of EPUB and HTML files',
  },
  {
    name: 'noble-hashes and noble-ciphers',
    version: '@noble/hashes 2.4.0, @noble/ciphers 2.4.0',
    license: 'MIT',
    source: 'https://github.com/paulmillr/noble-hashes',
    use: 'Encryption and hashes',
  },
  {
    name: 'node-qrcode',
    version: 'qrcode 1.5.4',
    license: 'MIT',
    source: 'https://github.com/soldair/node-qrcode',
    use: 'Making QR codes',
  },
  {
    name: 'jsQR',
    version: 'jsqr 1.4.0',
    license: 'Apache-2.0',
    source: 'https://github.com/cozmo/jsQR',
    use: 'Reading QR codes',
  },
  {
    name: 'React',
    version: 'react 19.3.0',
    license: 'MIT',
    source: 'https://github.com/facebook/react',
    use: 'The user interface',
  },
  {
    name: 'TanStack Router',
    version: '@tanstack/react-router 1.170',
    license: 'MIT',
    source: 'https://github.com/TanStack/router',
    use: 'Pages and links',
  },
  {
    name: 'Material Design Icons',
    version: '@mdi/js 7.4.47',
    license: 'Apache-2.0',
    source: 'https://github.com/Templarian/MaterialDesign-JS',
    use: 'Icons',
  },
];

const FFMPEG_WASM_REPO = 'https://github.com/ffmpegwasm/ffmpeg.wasm';
const FFMPEG_SOURCE = 'https://github.com/FFmpeg/FFmpeg/tree/n5.1.4';
const FFMPEG_DOWNLOAD = 'https://ffmpeg.org/download.html';

const linkClass = 'underline underline-offset-2 hover:text-zinc-900 dark:hover:text-white';

function LicensesPage() {
  return (
    <article className="mx-auto w-full max-w-2xl px-5 py-8 md:px-10 md:py-14">
      <h1 className="text-2xl font-semibold tracking-tight">Open-source licences</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        The browser tools on this site are built on these open-source projects. Each is used under
        its own licence; follow the links for the licence text and the source code.
      </p>

      <section className="mt-10">
        <h2 className="font-semibold">FFmpeg (ffmpeg.wasm)</h2>
        <div className="mt-3 flex flex-col gap-3 text-zinc-700 dark:text-zinc-300">
          <p>
            The video and audio tools run <strong>FFmpeg 5.1.4</strong> compiled to WebAssembly by
            the ffmpeg.wasm project. This site serves the unmodified{' '}
            <code className="text-sm">@ffmpeg/core</code> 0.12.10 build (
            <code className="text-sm">ffmpeg-core.js</code> and{' '}
            <code className="text-sm">ffmpeg-core.wasm</code>) from npm. That build is configured
            with <code className="text-sm">--enable-gpl</code> and includes GPL libraries such as
            x264 and x265, so it is licensed under the{' '}
            <a className={linkClass} href="https://www.gnu.org/licenses/old-licenses/gpl-2.0.html">
              GNU General Public License, version 2 or later
            </a>{' '}
            (GPL-2.0-or-later).
          </p>
          <p>
            It also contains LAME, libvpx, Opus, Vorbis, Theora, libwebp, zlib, FreeType, FriBidi,
            libass and zimg, each under its own licence.
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              FFmpeg source code:{' '}
              <a className={linkClass} href={FFMPEG_SOURCE}>
                FFmpeg n5.1.4 on GitHub
              </a>{' '}
              (also on{' '}
              <a className={linkClass} href={FFMPEG_DOWNLOAD}>
                ffmpeg.org
              </a>
              ).
            </li>
            <li>
              Build scripts and the versions of the bundled libraries:{' '}
              <a className={linkClass} href={FFMPEG_WASM_REPO}>
                ffmpegwasm/ffmpeg.wasm
              </a>{' '}
              (core 0.12.10).
            </li>
            <li>
              The JavaScript wrapper that loads it, <code className="text-sm">@ffmpeg/ffmpeg</code>{' '}
              0.12.15, is MIT-licensed and comes from the same repository.
            </li>
          </ul>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="font-semibold">Other components</h2>
        <ul className="mt-3 flex flex-col divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {COMPONENTS.map((c) => (
            <li key={c.name} className="flex flex-col gap-0.5 px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <a className={`font-medium ${linkClass}`} href={c.source}>
                  {c.name}
                </a>
                <span className="text-sm text-zinc-600 dark:text-zinc-400">{c.license}</span>
              </div>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {c.use} · <span className="font-mono text-xs">{c.version}</span>
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          The site is built with Vite and styled with Tailwind CSS (both MIT). How your files are
          handled is described on the{' '}
          <Link to="/privacy" className={linkClass}>
            privacy page
          </Link>
          .
        </p>
      </section>
    </article>
  );
}
