#!/usr/bin/env bash
# Builds Risee.app from the Swift package.
#   ./scripts/build-app.sh            # release build into build/Risee.app
#   ./scripts/build-app.sh --open     # ...and launch it
set -euo pipefail
cd "$(dirname "$0")/.."

CONFIG=release
APP=build/Risee.app
VERSION=${RISEE_VERSION:-0.1.0}

swift build -c "$CONFIG"
BIN_DIR=$(swift build -c "$CONFIG" --show-bin-path)

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN_DIR/Risee" "$APP/Contents/MacOS/Risee"
cp Resources/*.png "$APP/Contents/Resources/"
cp Resources/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Risee</string>
  <key>CFBundleDisplayName</key><string>Risee</string>
  <key>CFBundleIdentifier</key><string>com.chriswu.risee</string>
  <key>CFBundleExecutable</key><string>Risee</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>${VERSION}</string>
  <key>CFBundleVersion</key><string>${VERSION}</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>LSUIElement</key><true/>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAccessibilityUsageDescription</key><string>Risee copies the text you have selected so you can translate or rewrite it.</string>
</dict>
</plist>
PLIST

# Sign with a Developer ID, so that macOS keeps the Accessibility permission between builds.
# RISEE_SIGN_IDENTITY picks another identity; "-" signs without one, as does a Mac that has none.
IDENTITY=${RISEE_SIGN_IDENTITY:-$(security find-identity -v -p codesigning 2>/dev/null \
  | awk '/"Developer ID Application:/ { print $2; exit }' || true)}
if [[ -n "$IDENTITY" && "$IDENTITY" != "-" ]]; then
  codesign --force --options runtime --timestamp --sign "$IDENTITY" "$APP"
  echo "Signed with a Developer ID"
else
  codesign --force --sign - "$APP"
  echo "Signed ad hoc: macOS will ask for the Accessibility permission again after each build"
fi
codesign --verify --strict "$APP"
echo "Built $APP ($(du -sh "$APP" | cut -f1))"

if [[ "${1:-}" == "--open" ]]; then
  pkill -x Risee 2>/dev/null || true
  open "$APP"
fi
