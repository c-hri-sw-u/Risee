# Building and releasing Risee

## Building

`./scripts/build-app.sh` builds `.build/Risee.app`; `--open` also launches it. It signs with the Developer ID certificate in your keychain, so macOS keeps the Accessibility permission from one build to the next. Without a certificate it signs ad hoc, and macOS asks again after each build.

The app icon is `Resources/AppIcon.icon`, made in Icon Composer. Compiling it needs Xcode 26 or later; older versions build with the plain `AppIcon.icns`. The DMG background is drawn by `scripts/make-dmg-background.swift`.

## Once, before the first release

1. Save notary credentials in the keychain. It asks for an app-specific password, made at account.apple.com:

   ```bash
   xcrun notarytool store-credentials risee-notary --apple-id <your Apple ID> --team-id <your team ID>
   ```

   To use a profile you already have for the same team, set `NOTARY_PROFILE` when running the release script.

2. Make the key that signs updates. The private half stays in the login keychain; put the public half it prints in `Resources/Info.plist`, as `SUPublicEDKey`. Until that is there, the app has no updater and its menu items are hidden:

   ```bash
   .build/artifacts/sparkle/Sparkle/bin/generate_keys --account risee
   ```

   Back it up into a password manager, then delete the file. Without this key, installed copies can't be updated any more:

   ```bash
   .build/artifacts/sparkle/Sparkle/bin/generate_keys --account risee -x risee-sparkle.key
   ```

## Each release

1. In `Resources/Info.plist`, raise both `CFBundleShortVersionString` and `CFBundleVersion`. The second is a whole number, and the one that decides what is newer. Add `## X.Y.Z` to the top of `CHANGELOG.md`: the update window shows its text. Merge into `main`.
2. Run `scripts/release.sh`. It builds, signs, notarizes and staples, and writes the zip, the DMG and `appcast.xml` to `build/release`. `--no-notarize` is a dry run that sends nothing to Apple.
3. Try the app it built.
4. Tag `vX.Y.Z` and publish a GitHub Release with **all three files**. Installed copies look for `appcast.xml` in the latest release, so a release without it stops updates for everyone.
5. Run `scripts/bump-cask.sh` to point the Homebrew cask in `c-hri-sw-u/homebrew-risee` at it.

Never replace the files of a published release: the update signature and the cask's checksum would no longer match. Publish a new version instead.
