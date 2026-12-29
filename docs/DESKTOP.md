# Enclave Desktop

The experimental desktop edition uses Electron and the same locally bundled UI and
cryptographic implementation as Enclave for the web. It supports the existing
Password, OpenPGP, native age (including hybrid and password modes), and Redacted
backup decryption workflows without introducing a different encrypted file format.
The desktop-only build removes the client-side processing banner, feature tiles,
Safari warning and offline HTML download link. The web and offline HTML editions
retain their original presentation.

## Releases and upgrades

Desktop releases use **desktop-vMAJOR.MINOR.PATCH** (or a numbered alpha/beta/rc
suffix) in [GitHub Releases](https://github.com/hopeugetherpes/enclave/releases).
They are independent of the web/offline release version. A stable desktop
installation is not prompted to install a prerelease.

At launch, the native main process performs a single HTTPS request to the fixed
public GitHub Releases API for this repository. It compares release tags locally.
No credentials, files, filename, password, keys, device identifier, or installed
version are included. GitHub necessarily receives standard network metadata
such as IP address and request timing. The request has a bounded size and timeout;
unavailable internet does not prevent encryption or decryption.

If a newer desktop release exists, a native dialog offers to open its official
GitHub release page in the default browser. Downloads and installations are
manual; no silent updates, remote code execution, or privileged auto-installer.
Disable the optional startup request from **Updates > Check for updates at launch**.
A manual check remains available via **Updates > Check for updates…**.
Only that boolean preference is stored by Enclave's desktop wrapper. The
Microsoft Store edition disables these checks and lets the Store deliver updates.

## Installation packages and verification

GitHub Actions builds Windows x64 NSIS installers, macOS Apple Silicon and Intel
DMG images, and Linux x64 Debian packages and AppImages. A successful trusted
main-branch run publishes the version once, with SHA-256 checksums and a keyless
Sigstore signature bundle. Pull requests build and test but do not publish.
For Mac computers with M1, M2, M3, M4, or any later Apple Silicon chip, choose
**mac-arm64.dmg**. The Intel **mac-x64.dmg** requires Rosetta on Apple Silicon;
Apple has announced the end of general Rosetta compatibility starting with macOS
28. Check Finder > Get Info > Kind if macOS warns that an Apple Silicon update is
required. CI verifies the executable and all bundled Mach-O helpers in the
actual DMG before upload, including its ad-hoc signature. Both DMGs are packaged
on the Intel macOS runner from the pinned Electron runtime using explicit
architecture flags. The host smoke test validates the hardened renderer and
encryption round trip; it is not an ARM64 runtime test. A separate **Enclave
Apple Silicon validation** workflow downloads the exact ARM64 DMG and renderer
from each successful main-branch push, checks the package on an ARM64 runner,
runs the native Electron smoke test and launches the installed app. Retry that
workflow independently if Apple Silicon runners are unavailable. A missing
native runner no longer blocks packaging or publishing the architecture-verified
installers; native validation status is reported separately. This is separate
from notarization.

Electron and build tooling are pinned in desktop/package-lock.json; the runtime
binary and all browser assets are included in each installed app. No server
or Vercel configuration is needed to run it.

Verify the checksum signature before comparing the installer checksum:

```sh
cosign verify-blob --bundle SHA256SUMS.sigstore.json \
  --certificate-identity 'https://github.com/hopeugetherpes/enclave/.github/workflows/desktop.yml@refs/heads/main' \
  --certificate-oidc-issuer 'https://token.actions.githubusercontent.com' SHA256SUMS
sha256sum -c SHA256SUMS
```

These signatures authenticate the checksum files, not OS-level code signatures.
The initial macOS builds are ad-hoc signed, not Apple-notarized; the Windows
builds are not Authenticode-signed. OS warnings may occur. Do not bypass these
warnings for a download of unknown provenance. Flathub and the Mac App Store
are not part of this initial distribution.

## Microsoft Store distribution (preparation)

The Store packaging job reuses the same renderer, Electron version and security
configuration. It produces an unsigned x64 AppX for Microsoft's signing and
certification, not a standalone installer. The existing GitHub NSIS EXE remains
separate. No signing certificates or Microsoft credentials belong in the repository.

After reserving the app name in Partner Center, open **Product identity** and
copy the package identity name, publisher DN, publisher display name and reserved
application name verbatim. Main-branch pushes build the Store artifact for Enclave
Desktop using the public Partner Center identity in the workflow; increment the
three-component Store version for each new submission (the fourth component is
reserved for the Store). To build for a different identity or version, manually
run the **Enclave Desktop** workflow on `main` with all five Store inputs.
The workflow creates `store-submission-unsigned-appx` as an Actions artifact.
Do not submit `store-test-package-do-not-submit`: those builds use dummy identities.
The real AppX is submitted manually through Partner Center. The listing must
pass Microsoft's certification before the application can be distributed there.

The AppX declares `runFullTrust` because Electron is a packaged Win32 desktop
application; this is needed to run the bundled local runtime and native file
picker/save dialog. It does not imply administrator access. The renderer remains
sandboxed. No startup task or additional AppX capabilities are requested. For the
submission, describe the file-processing functionality and local-only cryptography,
provide the privacy policy, and complete the Store's age rating and applicable
legal/export declarations truthfully. Test installation and encryption/decryption
from the certified package before advertising the Store listing.

## Security model

- The renderer loads only bundled resources from a registered secure local origin.
- Node integration, preload bridges, webviews, remote navigation, developer tools
  and renderer network requests are disabled. Context isolation and Chromium
  sandboxing are enabled. The CSP denies connections and restricts scripts to
  the locally built assets and exact hashes.
- Local downloads go through Electron's operating-system save dialog. External
  documentation opens only fixed allowlisted public URLs in the system browser.
- The web session is non-persistent; there is no analytics or crash-upload service.
  The optional update request is separate from the renderer. These security
  controls do not replace the OS trust boundary or a supported, patched Electron.
- Electron must be maintained as a security-sensitive dependency. Monitor upstream
  advisories and release a new desktop version promptly when needed.

## Build from source

Node.js 24 and pnpm 10.34.5 are required. Run from the repository root:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm check
pnpm test
node desktop/build-renderer.mjs
cd desktop
npm ci --ignore-scripts
npm audit --audit-level high
node node_modules/electron/install.js
npm test
npm start
# Run the platform smoke test (requires an available display):
npm run smoke
# Build the native platform's installer:
npm run package
```

The desktop pipeline does not change the Vercel deployment or the standalone
HTML format. The Enclave code remains under CC0; Electron and all third-party
components retain their original licenses.
