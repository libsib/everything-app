#!/usr/bin/env bash
# Build an installable Android APK locally (no EAS).
#
# Usage:
#   ./scripts/local-apk-build.sh            # release APK (default)
#   ./scripts/local-apk-build.sh debug      # debug APK (needs Metro: bun start)
#   ARCH=all ./scripts/local-apk-build.sh   # all CPU architectures (default: arm64-v8a)
#
# Version comes from package.json (see app.config.js). Bump with: bun run version:patch
# Output: dist/everything-v<version>-<build>-<type>.apk
set -euo pipefail

cd "$(dirname "$0")/.."

BUILD_TYPE="${1:-release}"
ARCH="${ARCH:-arm64-v8a}"

case "$BUILD_TYPE" in
  release | debug) ;;
  *)
    echo "Unknown build type '$BUILD_TYPE' (use: release | debug)" >&2
    exit 1
    ;;
esac

# Prefer JDK 17 (the version React Native/Android Gradle Plugin are tested against).
if command -v brew >/dev/null && brew --prefix openjdk@17 >/dev/null 2>&1; then
  export JAVA_HOME="$(brew --prefix openjdk@17)/libexec/openjdk.jdk/Contents/Home"
  export PATH="$JAVA_HOME/bin:$PATH"
fi

# Load local release signing credentials if present (never committed to git).
if [ "$BUILD_TYPE" = "release" ] && [ -z "${EVERYTHING_STORE_FILE:-}" ] && [ -f "$HOME/.android/everything-release.env" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.android/everything-release.env"
fi

if [ "$BUILD_TYPE" = "release" ]; then
  if [ -n "${EVERYTHING_STORE_FILE:-}" ]; then
    echo "==> Signing release APK with keystore: $EVERYTHING_STORE_FILE"
  else
    echo "==> WARNING: EVERYTHING_STORE_FILE not set; release APK will use debug keystore" >&2
  fi
fi

VERSION="$(node -p "require('./package.json').version")"
VERSION_CODE="$(bunx expo config --type public --json | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).android.versionCode))")"

echo "==> everything-app v${VERSION} (versionCode ${VERSION_CODE}), ${BUILD_TYPE}, arch: ${ARCH}"

echo "==> Generating native android/ project..."
bunx expo prebuild --platform android --no-install

GRADLE_ARGS=()
if [ "$ARCH" != "all" ]; then
  GRADLE_ARGS+=("-PreactNativeArchitectures=${ARCH}")
fi

BUILD_TYPE_CAP="$(printf '%s' "$BUILD_TYPE" | awk '{print toupper(substr($0,1,1)) substr($0,2)}')"

echo "==> Building APK (assemble${BUILD_TYPE_CAP})..."
(cd android && ./gradlew "assemble${BUILD_TYPE_CAP}" "${GRADLE_ARGS[@]+"${GRADLE_ARGS[@]}"}")

SRC="android/app/build/outputs/apk/${BUILD_TYPE}/app-${BUILD_TYPE}.apk"
mkdir -p dist
OUT="dist/everything-v${VERSION}-${VERSION_CODE}-${BUILD_TYPE}.apk"
cp "$SRC" "$OUT"

echo "==> Done: $OUT ($(du -h "$OUT" | cut -f1))"
echo "    Install on a connected device: adb install -r $OUT"
