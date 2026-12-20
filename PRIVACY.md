# Privacy and threat model

Enclave performs encryption and decryption locally. The web and offline HTML editions have no analytics, advertising, account,
database, upload endpoint, or runtime API. A restrictive Content Security Policy blocks `fetch`, XHR, WebSocket,
EventSource, and beacon connections, and prevents remote scripts, images, fonts, media, frames, and form submissions.

## What the hosted service can observe

Loading <https://enclave.anatole.co> still creates ordinary HTTPS requests for the page and its same-origin static
assets. The hosting provider can therefore observe connection metadata such as IP address, time, requested path, and
user agent. Files, passwords, PGP and age keys, filenames, and decrypted content are never sent by the application.

Following a link to GitHub or another site creates a request to that site. Enclave uses a no-referrer policy and
`rel="noreferrer"` so the destination does not receive the Enclave page URL as a referrer.

For the strongest protection against a compromised host, DNS, or live deployment, download the signed offline HTML
from a GitHub Release, verify its Sigstore signature and SHA-256 checksum, disconnect from the network, and then open
the verified file locally. The offline edition has a separate policy with `connect-src 'none'` and embeds all runtime
resources.

## Desktop edition: optional update check

The experimental Electron edition includes the same local encryption engine and does not upload files, filenames,
passwords, keys or decrypted content. Its renderer cannot make network requests. At startup, a separate native process
checks the public GitHub Releases API for newer desktop versions. GitHub receives ordinary connection metadata such as
IP address and request timing, but the request includes no credentials or installed version. Enclave performs the version
comparison locally and only offers a link to the official release; installation is manual. Disable the startup check
from the Updates menu to use the desktop edition without this request. The application works offline.
The Microsoft Store distribution, if certified, disables Enclave’s GitHub update check and relies on Microsoft Store updates; the Store may process ordinary installation and update metadata under its own privacy policy.
See [Desktop documentation](docs/DESKTOP.md).

## Android edition: optional native update check

Starting with Enclave Android beta.2, the application checks the public GitHub Releases API on launch
(at most once every 24 hours automatically). The fixed-purpose native request sends no installed version,
account identifiers, passwords, keys, filenames or file contents. GitHub receives ordinary connection metadata,
including IP address and request timing. The app compares Android release versions locally, including prereleases
that have an uploaded APK, and offers an external browser link; installation is always manual.
Disable the startup check using the Update settings gear. The app retains the Android INTERNET permission
even when checks are disabled, but its cryptographic WebView blocks network loads and retains its restrictive CSP
and disabled native HTTP/cookie plugins. No general storage or installer permission, recurring background network
job or push notification service is used. Crypto operations remain available entirely offline.
See [Android documentation](docs/ANDROID.md).

## What encrypted files reveal

- Ciphertext length reveals the approximate plaintext size.
- Password-encrypted files contain a recognizable Enclave format marker plus non-secret KDF parameters, salt, and a
  secretstream header. The original filename and media type are encrypted in the current format.
- Legacy Enclave files supported for decryption stored their filename, media type, and size in plaintext metadata.
- OpenPGP ciphertext is recognizable as OpenPGP data. Recipient-key information may be discoverable from ordinary
  OpenPGP packet metadata unless the protocol and key configuration hide it.
- Experimental age output is standard binary age ciphertext. The visible downloaded filename is not encrypted, and the
  number and types of recipient stanzas are visible; only the payload is encrypted.

## Security boundaries

Enclave cannot protect data from a compromised browser, extension, operating system, keyboard, clipboard, or device.
JavaScript strings such as passwords and armored private keys cannot be reliably overwritten; they are cleared from UI
state after use and become eligible for garbage collection. Mutable key and plaintext byte buffers are overwritten on a
best-effort basis after use, but the browser and runtime may retain internal copies.

Authenticated decryption proves that ciphertext was not altered under the password or recipient key. It does not scan
the recovered file for malware. Password mode does not identify the sender, and Enclave's OpenPGP mode encrypts but does
not sign files. The experimental age mode also provides no sender authentication. Verify public-key fingerprints out of band and treat unexpected decrypted files as untrusted.

There is no password recovery, escrow, or server-side copy. Losing the password or usable private key permanently loses
access to the data.
