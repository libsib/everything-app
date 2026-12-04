const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Configures Android release signing from Gradle properties or environment variables:
 *   EVERYTHING_STORE_FILE, EVERYTHING_STORE_PASSWORD,
 *   EVERYTHING_KEY_ALIAS, EVERYTHING_KEY_PASSWORD
 * Falls back to debug signing when those variables are not provided.
 */
module.exports = function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    let contents = mod.modResults.contents;

    const releaseBlock = `        release {
            def ksFile = findProperty('EVERYTHING_STORE_FILE') ?: System.getenv('EVERYTHING_STORE_FILE')
            if (ksFile) {
                storeFile file(ksFile)
                storePassword findProperty('EVERYTHING_STORE_PASSWORD') ?: System.getenv('EVERYTHING_STORE_PASSWORD')
                keyAlias findProperty('EVERYTHING_KEY_ALIAS') ?: System.getenv('EVERYTHING_KEY_ALIAS')
                keyPassword findProperty('EVERYTHING_KEY_PASSWORD') ?: System.getenv('EVERYTHING_KEY_PASSWORD')
            }
        }`;

    if (!contents.includes('EVERYTHING_STORE_FILE')) {
      contents = contents.replace(
        /(signingConfigs\s*\{\s*\n\s*debug\s*\{[\s\S]*?\n\s*\})/,
        `$1\n${releaseBlock}`,
      );
      contents = contents.replace(
        /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
        `$1signingConfig = (findProperty('EVERYTHING_STORE_FILE') ?: System.getenv('EVERYTHING_STORE_FILE')) ? signingConfigs.release : signingConfigs.debug`,
      );
    }

    mod.modResults.contents = contents;
    return mod;
  });
};
