/**
 * Tools that run in the browser: catalog id → lazily loaded component, so each tool
 * is its own chunk and the rest of the site never downloads its code.
 *
 * Adding one (see apps/web/README.md, "How to add a web tool"):
 *   1. Put the tool in `./<id>/index.tsx` with a default-exported component.
 *   2. Add `'<id>': lazy(() => import('./<id>'))` below.
 *   3. Add `'web'` to the tool's `platforms` in packages/catalog/src/tools.ts.
 * `bun run test` fails if 2 and 3 disagree.
 */
import type { ToolId } from '@everything/catalog';
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export type WebTool = LazyExoticComponent<ComponentType>;

export const webTools = {
  'audio-compress': lazy(() => import('./audio-compress')),
  'audio-convert': lazy(() => import('./audio-convert')),
  'audio-cut': lazy(() => import('./audio-cut')),
  'audio-extract': lazy(() => import('./audio-extract')),
  'audio-volume': lazy(() => import('./audio-volume')),
  calculators: lazy(() => import('./calculators')),
  'comic-to-pdf': lazy(() => import('./comic-to-pdf')),
  'compress-hub': lazy(() => import('./compress-hub')),
  'compress-target': lazy(() => import('./compress-target')),
  'currency-convert': lazy(() => import('./currency-convert')),
  'doc-viewer': lazy(() => import('./doc-viewer')),
  'ebook-reader': lazy(() => import('./ebook-reader')),
  'epub-to-pdf': lazy(() => import('./epub-to-pdf')),
  'excel-to-pdf': lazy(() => import('./excel-to-pdf')),
  'file-encrypt': lazy(() => import('./file-encrypt')),
  'image-collage': lazy(() => import('./image-collage')),
  'image-compress': lazy(() => import('./image-compress')),
  'image-convert': lazy(() => import('./image-convert')),
  'image-edit': lazy(() => import('./image-edit')),
  'image-metadata': lazy(() => import('./image-metadata')),
  'image-presets': lazy(() => import('./image-presets')),
  'image-resize': lazy(() => import('./image-resize')),
  'images-to-pdf': lazy(() => import('./images-to-pdf')),
  'markdown-to-pdf': lazy(() => import('./markdown-to-pdf')),
  'pdf-compress': lazy(() => import('./pdf-compress')),
  'pdf-edit': lazy(() => import('./pdf-edit')),
  'pdf-forms': lazy(() => import('./pdf-forms')),
  'pdf-images': lazy(() => import('./pdf-images')),
  'pdf-merge': lazy(() => import('./pdf-merge')),
  'pdf-organize': lazy(() => import('./pdf-organize')),
  'pdf-protect': lazy(() => import('./pdf-protect')),
  'pdf-rotate': lazy(() => import('./pdf-rotate')),
  'pdf-sign': lazy(() => import('./pdf-sign')),
  'pdf-split': lazy(() => import('./pdf-split')),
  'pdf-stamp': lazy(() => import('./pdf-stamp')),
  'pdf-to-images': lazy(() => import('./pdf-to-images')),
  'pdf-to-text': lazy(() => import('./pdf-to-text')),
  'pdf-viewer': lazy(() => import('./pdf-viewer')),
  'qr-code': lazy(() => import('./qr-code')),
  'sheet-viewer': lazy(() => import('./sheet-viewer')),
  'text-compare': lazy(() => import('./text-compare')),
  'text-to-pdf': lazy(() => import('./text-to-pdf')),
  'text-tools': lazy(() => import('./text-tools')),
  'unit-convert': lazy(() => import('./unit-convert')),
  'video-compress': lazy(() => import('./video-compress')),
  'video-crop': lazy(() => import('./video-crop')),
  'video-frame': lazy(() => import('./video-frame')),
  'video-gif': lazy(() => import('./video-gif')),
  'video-merge': lazy(() => import('./video-merge')),
  'video-speed': lazy(() => import('./video-speed')),
  'video-to-mp3': lazy(() => import('./video-to-mp3')),
  'video-trim': lazy(() => import('./video-trim')),
  'voice-recorder': lazy(() => import('./voice-recorder')),
  'word-to-pdf': lazy(() => import('./word-to-pdf')),
  'zip-tools': lazy(() => import('./zip-tools')),
} satisfies Partial<Record<ToolId, WebTool>>;

export type WebToolId = keyof typeof webTools;

/** Ids of every tool with a web implementation. */
export const webToolIds = Object.keys(webTools) as WebToolId[];

/** The tool's web component, or undefined when it only runs in the app. */
export function getWebTool(id: string): WebTool | undefined {
  return Object.hasOwn(webTools, id) ? webTools[id as WebToolId] : undefined;
}
