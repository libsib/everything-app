const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Sets `android:largeHeap="true"` so memory-hungry on-device work has room: scrypt for
 * password encryption needs ~128 MiB in one array, and pdf-lib holds whole PDFs in memory.
 * Without it, low-end phones (192–256 MiB heap limit) can hit OutOfMemoryError.
 */
module.exports = function withLargeHeap(config) {
  return withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (app) app.$['android:largeHeap'] = 'true';
    return mod;
  });
};
