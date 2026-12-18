#!/usr/bin/env bash
# Builds Risee.app from the Swift package.
#   ./scripts/build-app.sh            # release build into .build/Risee.app
#   ./scripts/build-app.sh --open     # ...and launch it
set -euo pipefail
cd "$(dirname "$0")/.."

CONFIG=release
# In a hidden folder, so that Spotlight and the list of apps show only the installed copy
APP=.build/Risee.app

# The newer "swiftbuild" build system (the default since Xcode 27) records macOS 14 as the SDK in the
# app, so macOS 27 draws it the old way, without Liquid Glass. The native one records the real SDK.
BUILD=(swift build -c "$CONFIG")
if swift build --help 2>/dev/null | grep -q -- '--build-system'; then BUILD+=(--build-system native); fi
"${BUILD[@]}"
BIN_DIR=$("${BUILD[@]}" --show-bin-path)

rm -rf .build/Risee.app
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Frameworks" "$APP/Contents/Resources/Licenses"
cp "$BIN_DIR/Risee" "$APP/Contents/MacOS/Risee"
cp Resources/*.png Resources/AppIcon.icns "$APP/Contents/Resources/"
# The app icon, made in Icon Composer. Xcode before 26 can't compile it: the app then has only the .icns
ICONS=$(mktemp -d)
if xcrun actool Resources/AppIcon.icon --compile "$ICONS" --app-icon AppIcon --platform macosx \
     --minimum-deployment-target 14.0 --target-device mac --output-partial-info-plist "$ICONS/partial.plist" >/dev/null 2>&1 \
   && [[ -f "$ICONS/Assets.car" && -f "$ICONS/AppIcon.icns" ]]; then
  cp "$ICONS/Assets.car" "$ICONS/AppIcon.icns" "$APP/Contents/Resources/"
else
  echo "Using the plain .icns icon: this Xcode can't compile AppIcon.icon"
fi
cp Resources/Info.plist "$APP/Contents/Info.plist"
cp Resources/Sparkle-LICENSE.txt "$APP/Contents/Resources/Licenses/"

# Sparkle, the updater. Its XPC services are only for sandboxed apps, and its headers only for building
FW="$APP/Contents/Frameworks/Sparkle.framework"
ditto "$(find .build/artifacts/sparkle -type d -name Sparkle.framework | head -1)" "$FW"
for part in XPCServices Headers PrivateHeaders Modules; do
  rm -rf "${FW:?}/${part:?}" "${FW:?}/Versions/B/${part:?}"
done

# Sign with a Developer ID, so that macOS keeps the Accessibility permission between builds.
# RISEE_SIGN_IDENTITY picks another identity; "-" signs without one, as does a Mac that has none.
IDENTITY=${RISEE_SIGN_IDENTITY:-$(security find-identity -v -p codesigning 2>/dev/null \
  | awk '/"Developer ID Application:/ { print $2; exit }' || true)}
if [[ -n "$IDENTITY" && "$IDENTITY" != "-" ]]; then
  SIGN=(--options runtime --timestamp --sign "$IDENTITY")
  echo "Signing with a Developer ID"
else
  SIGN=(--sign -)
  echo "Signing ad hoc: macOS will ask for the Accessibility permission again after each build"
fi
# Inside out: each signature covers the ones within it
for part in "$FW/Versions/B/Autoupdate" "$FW/Versions/B/Updater.app" "$FW"; do
  codesign --force "${SIGN[@]}" "$part"
done
codesign --force "${SIGN[@]}" --entitlements Resources/Risee.entitlements "$APP"
codesign --verify --strict --deep "$APP"
echo "Built $APP ($(du -sh "$APP" | cut -f1))"

if [[ "${1:-}" == "--open" ]]; then
  pkill -x Risee 2>/dev/null || true
  open "$APP"
fi
