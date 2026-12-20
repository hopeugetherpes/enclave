# Enclave Android (beta)

The Android edition uses [Capacitor](https://github.com/ionic-team/capacitor) 9.2.0 (MIT) and Android System WebView. It builds from the same Next.js renderer as Enclave Desktop, with the same checked-in age bundle, Libsodium, Argon2id, XChaCha20-Poly1305 and OpenPGP.js; it does not introduce a new encryption format. The existing Redacted recovery feature is also available. Enclave's own code remains CC0; third-party licenses apply and are included in the application.

## Install

- Download the signed `Enclave-Android-<version>.apk` from [GitHub Releases](https://github.com/hopeugetherpes/enclave/releases). Android 8.0 (API 26) or newer and an up-to-date System WebView (version 120 or newer) are required.
- Verify the download against `SHA256SUMS` and, optionally, the Sigstore bundle using the release workflow identity. Android may ask permission for your browser or file manager to install this APK. Only grant it to a trusted source, and revoke it afterwards if you do not need it.
- The application ID is `co.anatole.enclave`. The persistent certificate SHA-256 fingerprint is `91:D3:6A:37:C9:11:C3:90:18:46:71:6C:78:DC:FD:57:27:C4:45:37:F3:DD:53:07:63:42:98:E7:5C:79:A1:49`. To inspect this locally with Android SDK Build Tools, run `apksigner verify --verbose --print-certs Enclave-Android-<version>.apk` and compare the fingerprint. The APK signature is separate from the encryption of user files.
- Install a later release over the previous one; Android checks the signature and monotonically increasing version code. Starting with beta.2, the native update checker notifies users when a newer Android release with an uploaded signed APK is listed on GitHub (including prereleases). Tap the update settings gear to disable checks at launch or check manually. The app opens the official release in an external browser; it never downloads or installs an APK itself. Users on beta.1 must install beta.2 manually once.

## Privacy and file handling

- All cryptographic processing and the UI are bundled locally. No general storage or APK installer permission, analytics, account, ad SDK or file upload. The Android INTERNET permission is used by a fixed-purpose native update checker. It contacts only the public GitHub Releases API at launch (at most once per 24 hours automatically), without sending the installed version, keys, filenames, or user content; GitHub receives ordinary connection metadata such as IP address and timing. Checks are enabled by default but can be disabled persistently in Update settings; a manual check remains available. No periodic background jobs or push notifications. The WebView blocks network loads independently of the native permission. The app preserves the shared renderer's restrictive CSP (`connect-src 'none'`), uses the local HTTPS origin provided by Capacitor, and disables WebView debugging, native HTTP/cookie plugins, cleartext traffic and app backup.
- The file import control uses Capacitor's Android system chooser (no access to other files). Exports use `ACTION_CREATE_DOCUMENT` and only write to a file selected by the user. The bridge validates the session, exact byte count and individual chunks of up to 256 KiB. No intermediate plaintext file is written by the bridge. A failed save may leave an incomplete document if its provider cannot delete it; check the selected destination.
- Android may offer cloud-backed document providers or external browsers when you choose a file or tap a documentation link. These are separate apps/services; choose local device storage for sensitive files. The app cannot guarantee the behavior of Android, its keyboard, installed file providers, or a compromised device. Private keys and decrypted exports are plaintext unless separately protected. Mobile memory remains a practical limit, especially for PGP and large files.
- The default appearance is dark; use the lightbulb to change it. Desktop-only web notices are omitted.

## Build and verification

Use Node.js 24, pnpm 10.34.5, JDK 21, the Android SDK platform 37.0 and build-tools 37.0.0. From the repository root:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm check
pnpm test
(cd mobile && npm ci --ignore-scripts)
node mobile/build-renderer.mjs
(cd mobile && npx --no-install cap sync android)
(cd mobile/android && ./gradlew --no-daemon :app:assembleRelease :app:lintRelease)
```

This produces an unsigned release APK at `mobile/android/app/build/outputs/apk/release/app-release-unsigned.apk`; do not distribute unsigned or debug builds as official releases. GitHub Actions performs the shared crypto tests, Android lint, a WebView password round trip on an offline Android emulator, native bridge checks, update selection and offline settings checks, and system picker cancellation, verifies permissions, and signs the release using the persistent secret keystore. The release step verifies the certificate and publishes an APK and cryptographically signed checksums only after the validation job succeeds. Physical Android device testing is recommended before relying on the beta for sensitive data.

For each new mobile release, update `mobile/package.json`, its lockfile's version, and `versionName` **and increment `versionCode`** in `mobile/android/app/build.gradle`. The workflow never overwrites an existing release; Android version codes and the signing identity must be maintained for upgrades. The signing key and its password must never be published; preserve the private backup separately and restrict release workflow modification to trusted maintainers. Android beta releases do not replace the default web/offline release or desktop release tags.
