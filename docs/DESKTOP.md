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
Only that boolean preference is stored by Enclave's desktop wrapper.

## Installation packages and verification

GitHub Actions builds Windows x64 NSIS installers, macOS Apple Silicon and Intel
DMG images, and Linux x64 Debian packages and AppImages. A successful trusted
main-branch run publishes the version once, with SHA-256 checksums and a keyless
Sigstore signature bundle. Pull requests build and test but do not publish.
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
