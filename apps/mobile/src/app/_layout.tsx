// First import: installs the crypto.getRandomValues polyfill before any PDF code runs.
import '@/core/pdf/security';

import { router, Stack } from 'expo-router';
import { useIncomingShare } from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { fileKindOf, type FileKind } from '@everything/docs';

import { persistSharedFile } from '@/core/media';
import { AppPrefsProvider, useAppPrefs } from '@/core/prefs';
import type { ToolManifest } from '@/core/types/tool';
import { categoryTone, ShareChooserModal, useTheme } from '@/core/ui';
import { TOOLS } from '@/features/registry';

type ShareKind =
  | 'url'
  | 'video'
  | 'pdf'
  | 'image'
  | 'audio'
  | 'zip'
  | 'epub'
  | 'cbz'
  | 'docx'
  | 'markdown'
  | 'sheet'
  | 'file';

const TOOL_IDS_BY_KIND: Record<ShareKind, readonly string[]> = {
  url: ['video-download'],
  video: [
    'video-compress',
    'compress-target',
    'video-trim',
    'video-merge',
    'video-speed',
    'video-crop',
    'video-frame',
    'video-gif',
    'audio-extract',
    'video-to-mp3',
    'audio-volume',
    'file-encrypt',
  ],
  pdf: [
    'pdf-viewer',
    'pdf-merge',
    'pdf-split',
    'pdf-to-images',
    'pdf-images',
    'pdf-to-text',
    'pdf-rotate',
    'pdf-organize',
    'pdf-compress',
    'compress-target',
    'pdf-stamp',
    'pdf-edit',
    'pdf-sign',
    'pdf-forms',
    'pdf-protect',
    'file-encrypt',
  ],
  image: [
    'image-to-text',
    'image-compress',
    'image-resize',
    'image-convert',
    'compress-target',
    'image-presets',
    'image-edit',
    'image-metadata',
    'images-to-pdf',
    'image-collage',
    'file-encrypt',
  ],
  audio: ['audio-volume', 'audio-compress', 'audio-cut', 'audio-convert', 'file-encrypt'],
  zip: ['zip-tools', 'file-encrypt'],
  epub: ['ebook-reader', 'epub-to-pdf', 'file-encrypt'],
  cbz: ['ebook-reader', 'comic-to-pdf', 'file-encrypt'],
  docx: ['doc-viewer', 'word-to-pdf', 'file-encrypt'],
  // Markdown, HTML and plain text files.
  markdown: ['doc-viewer', 'markdown-to-pdf', 'file-encrypt'],
  sheet: ['sheet-viewer', 'excel-to-pdf', 'file-encrypt'],
  // Anything else (e.g. an encrypted .enc file) can still be encrypted or decrypted.
  file: ['file-encrypt'],
};

/** Share kinds of the files the document tools open (PDFs keep their own list). */
const DOC_SHARE_KIND: Partial<Record<FileKind, ShareKind>> = {
  pdf: 'pdf',
  epub: 'epub',
  cbz: 'cbz',
  docx: 'docx',
  markdown: 'markdown',
  html: 'markdown',
  text: 'markdown',
  sheet: 'sheet',
};

// Files opened from other apps land on /open; keep home underneath so Back goes there.
export const unstable_settings = { anchor: 'index' };

function extractUrl(text: string): string | null {
  const match = /https?:\/\/\S+/i.exec(text.trim());
  return match ? match[0] : null;
}

function RootLayoutContent() {
  const t = useTheme();
  const { prefs, recordRecentTool } = useAppPrefs();
  const { resolvedSharedPayloads, clearSharedPayloads } = useIncomingShare();
  const [picking, setPicking] = useState(false);

  const statusBarStyle =
    prefs.themeMode === 'dark' ? 'light' : prefs.themeMode === 'light' ? 'dark' : 'auto';

  const incoming = useMemo(() => {
    if (resolvedSharedPayloads.length === 0) return null;

    const first = resolvedSharedPayloads[0];
    const maybeUrl = extractUrl(first.value);
    if (
      maybeUrl &&
      (first.shareType === 'url' || first.shareType === 'text' || first.contentType === 'website')
    ) {
      return {
        kind: 'url' as const,
        subtitle: maybeUrl,
        url: maybeUrl,
        files: [] as typeof resolvedSharedPayloads,
      };
    }

    const filePayloads = resolvedSharedPayloads.filter((p) => p.contentUri);
    if (filePayloads.length === 0) return null;

    const mime = (filePayloads[0].contentMimeType ?? filePayloads[0].mimeType ?? '').toLowerCase();
    const name = (filePayloads[0].originalName ?? filePayloads[0].value ?? '').toLowerCase();
    const cType = filePayloads[0].contentType;
    const docKind = fileKindOf(name, mime);
    const docShare = docKind ? DOC_SHARE_KIND[docKind] : undefined;

    const isZip =
      mime === 'application/zip' ||
      mime === 'application/x-zip-compressed' ||
      name.endsWith('.zip');

    let kind: ShareKind;
    // Before zip: EPUB, Word, xlsx and CBZ files are zip archives inside.
    if (docShare) kind = docShare;
    else if (isZip) kind = 'zip';
    else if (cType === 'video' || mime.startsWith('video/')) kind = 'video';
    else if (cType === 'image' || mime.startsWith('image/')) kind = 'image';
    else if (cType === 'audio' || mime.startsWith('audio/')) kind = 'audio';
    else kind = 'file';

    const subtitle =
      filePayloads.length === 1
        ? (filePayloads[0].originalName ?? '1 file')
        : `${filePayloads.length} files`;

    return { kind, subtitle, url: null, files: filePayloads };
  }, [resolvedSharedPayloads]);

  const options: ToolManifest[] = useMemo(() => {
    if (!incoming) return [];
    const ids = TOOL_IDS_BY_KIND[incoming.kind];
    return ids
      .map((id) => TOOLS.find((tool) => tool.id === id))
      .filter((tool): tool is ToolManifest => Boolean(tool?.href));
  }, [incoming]);

  const onSelectTool = async (toolId: string) => {
    if (!incoming || picking) return;
    const tool = options.find((o) => o.id === toolId);
    if (!tool?.href) return;

    setPicking(true);
    try {
      if (incoming.kind === 'url' && incoming.url) {
        const sharedUrl = incoming.url;
        clearSharedPayloads();
        recordRecentTool('video-download');
        router.push({
          pathname: '/tools/video-download',
          params: { sharedUrl, ts: String(Date.now()) },
        });
        return;
      }

      const copied = [];
      for (const [i, p] of incoming.files.entries()) {
        if (!p.contentUri) continue;
        copied.push(
          await persistSharedFile(
            p.contentUri,
            p.originalName ?? `shared-${i + 1}`,
            p.contentMimeType ?? p.mimeType,
          ),
        );
      }
      clearSharedPayloads();
      if (copied.length === 0) return;

      recordRecentTool(tool.id);
      router.push({
        pathname: tool.href as '/tools/pdf-merge',
        params: { shared: JSON.stringify(copied), ts: String(Date.now()) },
      });
    } catch (e) {
      Alert.alert('Could not open shared item', e instanceof Error ? e.message : String(e));
    } finally {
      setPicking(false);
    }
  };

  return (
    <>
      <StatusBar style={statusBarStyle} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.bg },
          headerTintColor: t.text,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: t.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
      </Stack>

      <ShareChooserModal
        visible={Boolean(incoming && options.length > 0)}
        title="Open with…"
        subtitle={incoming?.subtitle}
        options={options.map((o) => ({
          id: o.id,
          title: o.title,
          description: o.description,
          icon: o.icon,
          tone: categoryTone(t, o.category),
        }))}
        busy={picking}
        onSelect={onSelectTool}
        onDismiss={clearSharedPayloads}
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <AppPrefsProvider>
      <RootLayoutContent />
    </AppPrefsProvider>
  );
}
