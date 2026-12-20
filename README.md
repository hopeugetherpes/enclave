<h1 align="center">🔒 Enclave</h1>

<!-- Update Desktop and Android asset URLs independently when publishing new versions. -->
<p align="center">
  <a href="https://github.com/hopeugetherpes/enclave/releases/download/desktop-v0.1.0-beta.2/Enclave-Desktop-0.1.0-beta.2-win-x64.exe"><img src="docs/assets/desktop-windows.svg" alt="Download Enclave for Windows x64 (.exe)" width="122" height="40"></a>
  <a href="https://github.com/hopeugetherpes/enclave/releases/download/android-v0.1.0-beta.1/Enclave-Android-0.1.0-beta.1.apk"><img src="docs/assets/android.svg" alt="Download Enclave for Android (.apk)" width="122" height="40"></a>
  <a href="https://github.com/hopeugetherpes/enclave/releases/download/desktop-v0.1.0-beta.2/Enclave-Desktop-0.1.0-beta.2-mac-arm64.dmg"><img src="docs/assets/desktop-macos-arm64.svg" alt="Download Enclave for macOS Apple Silicon (.dmg)" width="153" height="40"></a>
  <a href="https://github.com/hopeugetherpes/enclave/releases/download/desktop-v0.1.0-beta.2/Enclave-Desktop-0.1.0-beta.2-mac-x64.dmg"><img src="docs/assets/desktop-macos-intel.svg" alt="Download Enclave for macOS Intel (.dmg)" width="123" height="40"></a>
  <a href="https://github.com/hopeugetherpes/enclave/releases/download/desktop-v0.1.0-beta.2/Enclave-Desktop-0.1.0-beta.2-linux-amd64.deb"><img src="docs/assets/desktop-linux.svg" alt="Download Enclave for Linux amd64 (.deb)" width="122" height="40"></a>
</p>

<p align="center">
  <a href="https://github.com/hopeugetherpes/enclave/releases/download/desktop-v0.1.0-beta.2/Enclave-Desktop-0.1.0-beta.2-linux-x86_64.AppImage">Linux AppImage</a> ·
  <a href="docs/DESKTOP.md">Installation &amp; checksum verification</a> 
</p>

# **Secure File Encryption**

Enclave is a privacy-focused encryption application for Windows, macOS, Linux, Android and the web. Encrypt and decrypt any file type locally, without uploading your files, passwords or keys. Built with security and privacy as core principles.

## Purpose

Enclave provides authenticated XChaCha20-Poly1305 password encryption and OpenPGP public-key encryption for any file type. Files, passwords, and keys remain inside the browser throughout encryption and decryption.

**Key Features:**
- 🔐 **XChaCha20-Poly1305 Encryption** - Implemented with [Libsodium](https://github.com/jedisct1/libsodium)
- 📁 **Universal File Support** - Encrypt any file type (documents, images, videos, etc.)
- 📦 **Chunked Processing** - No application-imposed limit; practical limits depend on the browser, memory, and encryption method
- 🌐 **Local Processing** - No file, password, or key upload; no runtime API connection in the web/offline edition. Desktop and Android update checks are optional.
- 🎯 **No Application Data Collection** - No analytics, account, database, or telemetry in the application
- 📱 **Cross-Platform** - Works on any device with a modern browser
- 🆓 **[Open Source](https://github.com/hopeugetherpes/enclave)** - Fully auditable code under [CC0](https://github.com/hopeugetherpes/enclave/blob/main/LICENSE) license

## 📖 Usage

### Getting Started
1. Visit the [🔒 Enclave](https://enclave.anatole.co) web application
2. Choose your encryption method: [Password](https://github.com/hopeugetherpes/enclave/blob/main/README.md#password-requirements) or PGP Key
3. Drag and drop your file or click to select
4. Enter a strong password (minimum 16 characters with numbers, uppercase, and special characters)
5. Click "Encrypt File" to secure your data
6. Download the encrypted file with `.encrypted` extension

### Decryption
1. Select "Decrypt" mode
2. Upload your encrypted `.encrypted` file
3. Enter the same password used for encryption
4. Click "Decrypt File" to restore your original file
5. Download the decrypted file

### Recover Redacted notebook backups

The Password decryption method also accepts [Redacted](https://github.com/hopeugetherpes/redacted) `.encrypted` backups using the `REDACTED-backup-v1` format (including older backups named `.redacted`). Choose the backup, select Password, enter its original notebook password, and download `redacted-notepad.json`. All note titles and HTML content are preserved as JSON strings; Enclave does not render this HTML or export the notebook identifier or write capability.

Recovery is entirely local in both web and standalone offline editions, with no server requests or additional dependencies. This is read-only compatibility with Redacted's encrypted export format, not a way to restore a live notebook or create Redacted backups in Enclave. Redacted's 350,000-byte backup envelope and 250,000-byte plaintext limits apply. The existing Enclave password, PGP and age formats are unchanged.

### Password Requirements
For maximum security, passwords must include:
- ✅ At least 16 characters
- ✅ At least one number
- ✅ At least one uppercase letter  
- ✅ At least one special character


## ⚠️  Limitations


> [!WARNING]
> If you forget your password, your files cannot be recovered. There is no "forgot password" option by design.


- **Browser Compatibility**: Use a currently supported desktop browser. **[Safari and WebKit have additional limitations](https://github.com/hopeugetherpes/enclave/blob/main/public/safari_libsodium_crypto.md).**
- **Memory Usage**: Password mode processes file content in chunks. OpenPGP mode currently loads the complete file and may require several times its size in free memory.
- **File Safety**: Authenticated decryption does not scan recovered content for malware and does not prove who sent it.


### File Signature

Password-encrypted files use a recognizable Enclave magic number so the app can select the current format. Changing the marker makes the file invalid, but the marker itself is not secret. OpenPGP output is identifiable as OpenPGP ciphertext.

### Safari and Mobile Browsers

Safari, browsers on iPhone, and memory-constrained mobile browsers may fail on large files because of browser and WebAssembly memory limits. There is no reliable universal 1 GB threshold. Enclave does not use a service worker.


## 🛡️ Security Architecture

Enclave implements industry-standard cryptographic practices:

- **[XChaCha20-Poly1305](https://libsodium.gitbook.io/doc/secret-key_cryptography/aead/chacha20-poly1305/xchacha20-poly1305_construction)** - authenticated symmetric encryption using Libsodium secret streams
- **[Argon2id](https://github.com/p-h-c/phc-winner-argon2)** - password-based key derivation using Libsodium's moderate limits for newly encrypted files
- **OpenPGP.js** - recipient-key encryption and decryption; the exact public-key algorithm comes from the supplied PGP key
- **Implementation**: [Libsodium](https://github.com/jedisct1/libsodium) for password mode and OpenPGP.js for PGP mode

Read [PRIVACY.md](PRIVACY.md) for the complete threat model, host metadata, ciphertext leakage, browser-memory caveats, and offline verification guidance. The dated findings and remediations from the repository review are recorded in [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

## Desktop Software Version

Install Enclave on Windows (x64), macOS (Apple Silicon and Intel), or Linux (Debian/Ubuntu amd64 or AppImage). The Electron desktop edition works offline and uses the same local encryption engine and file formats as the web and standalone HTML editions, including Password, OpenPGP, experimental post-quantum age, and Redacted backup recovery. The optional update notification checks the public GitHub Releases API; it never uploads file data or silently installs updates.

Desktop installers are published separately from the web/offline HTML releases. Verify the signed SHA-256 checksums before installing. The current Windows installers are not Authenticode-signed; macOS builds are ad-hoc signed, not notarized. See [desktop documentation](docs/DESKTOP.md) for installation, checksum verification, and build instructions.

The web, offline HTML and desktop editions start in dark mode. Use the lightbulb in the header to switch themes. Web browsers may remember the appearance choice locally; the desktop renderer retains it only for the current session.

## Android application (beta)

Enclave Android reuses the Desktop renderer and local encryption engine through Capacitor, with the native Android system file picker, dark mode by default, no general storage or installer permission, and a native, disableable GitHub release check. The Android WebView blocks network loads; encryption remains offline. Signed APK builds are distributed in [GitHub Releases](https://github.com/hopeugetherpes/enclave/releases) once Android validation succeeds. See [Android installation and security documentation](docs/ANDROID.md).

## F-Droid 🚫

After careful consideration, we have decided not to publish Enclave on F-Droid.
While we obviously fully support open-source distribution and reproducible builds,

**F-Droid’s ecosystem has become unnecessarily rigid and hostile toward independent developers.**

Beyond their **drastic, all-or-nothing technical restrictions**, their submission pipeline feels 
**deliberately designed to create as much friction as possible—forcing maintainers of projects hosted on GitHub to jump through endless hoops on GitLab just to manage metadata and fight with fragile build scripts.**

Our time is much better spent actually building and securing Enclave than wrestling with F-Droid's bureaucracy :)

You can always grab the official releases (including the [APK](https://github.com/hopeugetherpes/enclave/releases)) directly from our GitHub repository.

## Post-Quantum Encryption (Age)

Enclave offers optional experimental native age encryption: hybrid post-quantum keys (ML-KEM-768 + X25519), symmetric passphrase-only encryption (scrypt + ChaCha20-Poly1305), and a two-layer hybrid key + file passphrase mode. The last mode requires both secrets and produces a nested .age.age file; private key export remains unchanged. It interoperates with age v1.4.0, using the locally checked-in Typage implementation; see [here](https://github.com/hopeugetherpes/enclave/blob/main/upstream/browser-age/README.md) for source provenance, licenses, and limitations. The existing Password and PGP formats are unchanged. These age modes are experimental.

## Development

### Prerequisites
- Node.js 24
- pnpm 10

### Installation
```bash
git clone https://github.com/hopeugetherpes/enclave.git
cd enclave
pnpm install --frozen-lockfile
pnpm dev
```

### Building
```bash
pnpm build
```

The production build is a static export written to `out/`. It also creates a portable offline edition:

- `out/enclave.html` — the complete application in one self-contained file
- `out/enclave.html.sha256` — a SHA-256 checksum for verifying that file

The build also generates `out/_headers` from `vercel.json` for compatible Cloudflare/Netlify-style static hosts. CI checks that the exported security headers match the Vercel configuration, including anti-framing protections. Hosts that serve responses through custom Worker code must apply the same headers in that response handler; the final public responses still need verification.

GitHub and ChatGPT Sites have separate source and publication histories. Updating this repository alone does not publish a new version to an existing ChatGPT Site. Publish the matching rebuilt export there as well.

The offline edition embeds its required CSS, JavaScript, Libsodium, and OpenPGP code. Its content-security policy blocks network connections, so it can be opened directly from disk without an internet connection. The hosted HTML receives a separate hash-based policy, while Vercel adds defense-in-depth security headers. The **Save offline .html** link in the website footer downloads the portable edition.

To regenerate only the portable file after `pnpm build:web`, run:

```bash
pnpm build:offline
```

## ▲ Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fhopeugetherpes%2Fenclave)

Enclave is configured for a zero-configuration deployment from GitHub:

1. In Vercel, choose **Add New → Project**.
2. Import `https://github.com/hopeugetherpes/enclave`.
3. Click **Deploy** without changing the detected settings.

The repository declares the Next.js framework, build command, static `out/` directory, and Node.js version. Vercel automatically detects pnpm from `pnpm-lock.yaml`. No environment variables, server, database, or external service are required. All age runtime sources are checked in; no upstream repository, fork, or CDN is needed at runtime. The **Save offline .html** link downloads the offline artifact from the deployment’s own origin, including when you deploy to a new Vercel domain.

---
