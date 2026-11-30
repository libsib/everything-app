const { withAndroidManifest, withGradleProperties } = require('expo/config-plugins');

/**
 * Configures Android for `youtubedl-android`:
 * 1. `android:extractNativeLibs="true"` in AndroidManifest.xml so bundled Python/FFmpeg
 *    `.so` binaries are extracted onto disk at install time.
 * 2. `expo.useLegacyPackaging=true` in gradle.properties so AGP packages jniLibs uncompressed/extractable.
 */
module.exports = function withYoutubeDl(config) {
  config = withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (app) {
      app.$['android:extractNativeLibs'] = 'true';
    }
    return mod;
  });

  config = withGradleProperties(config, (mod) => {
    const props = mod.modResults;
    const existing = props.find(
      (p) => p.type === 'property' && p.key === 'expo.useLegacyPackaging',
    );
    if (existing) {
      existing.value = 'true';
    } else {
      props.push({ type: 'property', key: 'expo.useLegacyPackaging', value: 'true' });
    }
    return mod;
  });

  return config;
};
