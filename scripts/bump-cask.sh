#!/usr/bin/env bash
# After a release is published: point the Homebrew cask (c-hri-sw-u/homebrew-risee) at it.
#
#   scripts/bump-cask.sh              # the version in Resources/Info.plist
#   scripts/bump-cask.sh 1.0.1
#
# Reads the DMG's sha256 from build/release, or downloads the published one. The tap is cloned next to this
# repository (../homebrew-risee) if it isn't there yet.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="${1:-$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" Resources/Info.plist)}"
DMG="build/release/Risee-$VERSION.dmg"
URL="https://github.com/c-hri-sw-u/Risee/releases/download/v$VERSION/Risee-$VERSION.dmg"
if [ -f "$DMG" ]; then
  SHA=$(shasum -a 256 "$DMG" | cut -d' ' -f1)
  [ "$(curl -sfL "$URL" | shasum -a 256 | cut -d' ' -f1)" = "$SHA" ] || { echo "The published DMG isn't $DMG." >&2; exit 1; }
else
  SHA=$(curl -sfL "$URL" | shasum -a 256 | cut -d' ' -f1)
fi
TAP="../homebrew-risee"
[ -d "$TAP/.git" ] || git clone -q https://github.com/c-hri-sw-u/homebrew-risee "$TAP"
CASK="$TAP/Casks/risee.rb"
git -C "$TAP" pull -q --ff-only
sed -i '' -e "s/^  version \".*\"/  version \"$VERSION\"/" -e "s/^  sha256 \".*\"/  sha256 \"$SHA\"/" "$CASK"
# Risee updates itself: Homebrew then leaves it alone unless asked (brew upgrade --greedy)
grep -q "auto_updates true" "$CASK" || sed -i '' -e 's/^  depends_on macos/  auto_updates true\n  depends_on macos/' "$CASK"
git -C "$TAP" commit -qam "Risee $VERSION" && git -C "$TAP" push -q
echo "▸ The cask is at $VERSION ($SHA)"
