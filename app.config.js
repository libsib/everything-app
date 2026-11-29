// Extends app.json. package.json "version" is the single source of truth:
//   expo.version        = "x.y.z"            (shown to users)
//   android.versionCode = x*10000 + y*100 + z (must strictly increase for updates to install)
//   ios.buildNumber     = same number as a string
// e.g. 0.1.0 -> 100, 0.1.5 -> 105, 1.2.3 -> 10203. Each part must stay 0-99.
const { version } = require('./package.json');

module.exports = ({ config }) => {
  const [major, minor, patch] = version.split('.').map(Number);
  if ([major, minor, patch].some((n) => !Number.isInteger(n) || n < 0 || n > 99)) {
    throw new Error(`package.json version "${version}" must be x.y.z with each part 0-99`);
  }
  const buildNumber = major * 10000 + minor * 100 + patch;

  return {
    ...config,
    version,
    android: { ...config.android, versionCode: buildNumber },
    ios: { ...config.ios, buildNumber: String(buildNumber) },
  };
};
