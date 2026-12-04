import * as Clipboard from 'expo-clipboard';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';

import { deleteFile } from '@/core/media';

import {
  fetchVideoInfo,
  startVideoDownload,
  updateYtDlpEngine,
  type DownloadedMedia,
  type DownloadJob,
  type DownloadProgress,
  type YtVideoInfo,
} from '../lib/engine';
import type { DownloadPreset } from '../lib/presets';

const KEEP_AWAKE_TAG = 'video-download';

export type DownloadState =
  | { status: 'idle' }
  | { status: 'loading-info' }
  | { status: 'downloading'; progress: DownloadProgress }
  | { status: 'done'; output: DownloadedMedia }
  | { status: 'error'; message: string };

export function isValidHttpUrl(raw: string): boolean {
  return /^https?:\/\/\S+/i.test(raw.trim());
}

export function useVideoDownload(initialUrl = '') {
  const [url, setUrlState] = useState(initialUrl);
  const [info, setInfo] = useState<YtVideoInfo | null>(null);
  const [state, setState] = useState<DownloadState>({ status: 'idle' });
  const [updating, setUpdating] = useState(false);
  const [updateNote, setUpdateNote] = useState<string | null>(null);

  const job = useRef<DownloadJob | null>(null);
  const outputUri = useRef<string | null>(null);
  const infoSeq = useRef(0);

  const discardOutput = useCallback(() => {
    if (outputUri.current) deleteFile(outputUri.current);
    outputUri.current = null;
  }, []);

  useEffect(
    () => () => {
      job.current?.cancel();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      discardOutput();
    },
    [discardOutput],
  );

  const setUrl = useCallback(
    (next: string) => {
      setUrlState(next);
      infoSeq.current++;
      setInfo(null);
      if (state.status !== 'downloading') {
        setState({ status: 'idle' });
      }
    },
    [state.status],
  );

  const paste = useCallback(async () => {
    const clip = (await Clipboard.getStringAsync()).trim();
    if (!clip) return;
    setUrl(clip);
  }, [setUrl]);

  const loadInfo = useCallback(
    async (targetUrl = url) => {
      const clean = targetUrl.trim();
      if (!isValidHttpUrl(clean) || state.status === 'downloading') return;
      const seq = ++infoSeq.current;
      setState({ status: 'loading-info' });
      try {
        const fetched = await fetchVideoInfo(clean);
        if (infoSeq.current !== seq) return;
        setInfo(fetched);
        setState({ status: 'idle' });
      } catch (e) {
        if (infoSeq.current !== seq) return;
        setState({
          status: 'error',
          message: e instanceof Error ? e.message : 'Could not fetch video details.',
        });
      }
    },
    [url, state.status],
  );

  const start = useCallback(
    async (preset: DownloadPreset) => {
      const clean = url.trim();
      if (!isValidHttpUrl(clean) || state.status === 'downloading') return;

      discardOutput();
      setState({
        status: 'downloading',
        progress: { fraction: 0, etaSec: 0, line: 'Starting…' },
      });
      await activateKeepAwakeAsync(KEEP_AWAKE_TAG);

      const current = startVideoDownload(clean, preset, (progress) =>
        setState((s) => (s.status === 'downloading' ? { ...s, progress } : s)),
      );
      job.current = current;

      try {
        const output = await current.result;
        if (job.current !== current) {
          deleteFile(output.file.uri);
          return;
        }
        outputUri.current = output.file.uri;
        setState({ status: 'done', output });
      } catch (e) {
        if (job.current !== current) return;
        setState({
          status: 'error',
          message: e instanceof Error ? e.message : 'Download failed.',
        });
      } finally {
        if (job.current === current) job.current = null;
        deactivateKeepAwake(KEEP_AWAKE_TAG);
      }
    },
    [url, state.status, discardOutput],
  );

  const cancel = useCallback(() => {
    if (state.status !== 'downloading') return;
    job.current?.cancel();
    job.current = null;
    deactivateKeepAwake(KEEP_AWAKE_TAG);
    setState({ status: 'idle' });
  }, [state.status]);

  const updateEngine = useCallback(async () => {
    if (updating || state.status === 'downloading') return;
    setUpdating(true);
    setUpdateNote(null);
    try {
      const res = await updateYtDlpEngine();
      setUpdateNote(res === 'done' ? 'yt-dlp updated to latest.' : 'yt-dlp is already up to date.');
    } catch (e) {
      setUpdateNote(e instanceof Error ? e.message : 'Could not update yt-dlp.');
    } finally {
      setUpdating(false);
    }
  }, [updating, state.status]);

  return {
    url,
    setUrl,
    info,
    state,
    updating,
    updateNote,
    paste,
    loadInfo,
    start,
    cancel,
    updateEngine,
  };
}
