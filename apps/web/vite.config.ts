import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    // The router plugin must come before react(). It (re)generates src/routeTree.gen.ts.
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  // Tool workers (`new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })`)
  // are built as ES modules, so they can share chunks with the page.
  worker: { format: 'es' },
  // ffmpeg.wasm starts its worker with `new URL('./worker.js', import.meta.url)`; the dev
  // server's dependency pre-bundling would move the file and break that URL.
  optimizeDeps: { exclude: ['@ffmpeg/ffmpeg'] },
});
