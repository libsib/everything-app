import { createFileRoute, Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { REPO_URL } from '../lib/site';

export const Route = createFileRoute('/privacy')({
  component: PrivacyPage,
});

const linkClass = 'underline underline-offset-2 hover:text-zinc-900 dark:hover:text-white';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-3 flex flex-col gap-3 text-zinc-700 dark:text-zinc-300">{children}</div>
    </section>
  );
}

function PrivacyPage() {
  return (
    <article className="mx-auto w-full max-w-2xl px-5 py-8 md:px-10 md:py-14">
      <h1 className="text-2xl font-semibold tracking-tight">Privacy</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Short version: your files are processed on your phone and are not uploaded anywhere.
      </p>

      <Section title="Your files stay on your device">
        <p>
          Every tool — PDF, video, audio, image and the utilities — does its work on the phone
          itself. The files you open, and the files the app creates, are not sent to a server.
        </p>
      </Section>

      <Section title="No account, no analytics">
        <p>
          There is no sign-up and no login. As far as the app's source code shows, it contains no
          analytics, tracking or advertising SDKs.
        </p>
      </Section>

      <Section title="When the app uses the network">
        <p>Only these features go online, and only when you use them:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Currency converter</strong> downloads exchange rates from the{' '}
            <a className={linkClass} href="https://frankfurter.dev">
              Frankfurter API
            </a>
            , which publishes European Central Bank (ECB) reference rates. The request contains no
            data about you or your files.
          </li>
          <li>
            <strong>Download video</strong> (Android) fetches the video from the URL you enter.
            Updating its download engine (yt-dlp) when you tap the update button downloads the
            latest version of that engine.
          </li>
        </ul>
        <p>Everything else works offline.</p>
      </Section>

      <Section title="This website">
        <p>
          This site has no cookies and no analytics. The download button asks the public GitHub API
          for the latest release, so your browser contacts GitHub when you open a page with that
          button.
        </p>
        <p>
          The tools that work in your browser run inside this page with your browser’s own engine.
          The files and text you give them are read on your device and the results are saved
          straight to it. Nothing is uploaded.
        </p>
        <p>
          The one browser tool that goes online is the <strong>Currency converter</strong>: it
          downloads ECB exchange rates from the Frankfurter API, like the app. The amounts you type
          stay in the page. A few tools keep something in your browser’s storage, on your device
          only:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>the currency converter saves the last rates (local storage) so it works offline;</li>
          <li>the QR code tool keeps your scan history (clear it from its History tab);</li>
          <li>
            the <strong>Voice recorder</strong> keeps your recordings in the browser’s IndexedDB so
            they survive a reload. They are never uploaded. Delete them one by one or with “Delete
            all” in the tool; clearing this site’s data in your browser removes them too.
          </li>
          <li>
            the <strong>PDF viewer</strong>, <strong>Ebook reader</strong>,{' '}
            <strong>Document viewer</strong> and <strong>Spreadsheet viewer</strong> keep the last
            10 files you opened (up to 200 MB) and where you stopped reading in IndexedDB, so you
            can reopen them. They are never uploaded. “Clear recent” in each viewer removes them.
            The readers also remember your text size and theme (local storage).
          </li>
        </ul>
        <p>
          The voice recorder uses your microphone only while you are recording, after your browser
          asks you for permission, and releases it when you stop.
        </p>
        <p>
          The sidebar remembers which tool groups you collapsed (local storage, on your device
          only).
        </p>
        <p>
          The video and audio tools run FFmpeg (ffmpeg.wasm) inside the page. The first time you
          start one, your browser downloads the FFmpeg engine (about 32 MB of program code, not your
          files) from this website, then keeps it in its cache. Your videos and audio are read and
          processed on your device and are never uploaded.
        </p>
        <p>
          The open-source components these tools use, and their licences, are listed on the{' '}
          <Link to="/licenses" className={linkClass}>
            licences page
          </Link>
          .
        </p>
      </Section>

      <Section title="Check it yourself">
        <p>
          The app is open source. You can read the code on{' '}
          <a className={linkClass} href={REPO_URL}>
            GitHub
          </a>
          .
        </p>
      </Section>
    </article>
  );
}
