# Experimental age browser compatibility

Tested on 2026-12-10, Linux x86-64, against the offline application in
`main` (ac74f64f9ab9fa3efbb728262f3adaeb8b21d59b).
The tested HTML was built from the same application source at 35280ef;
only README files changed between that revision and main.
SHA-256 of the tested HTML:
`0ebf8cf2e68c5bd25a37a69821ba5a34ca7d2d1c844a1fde6c5b44e2d18c9a2c`.

| Browser / engine | Hybrid ML-KEM-768 + X25519 | Passphrase | Hybrid + passphrase | Download verification |
| --- | --- | --- | --- | --- |
| Headless Chromium 158.0.8127.0 (Blink, Playwright) | Pass | Pass | Pass | Saved file |
| Playwright Firefox 151.0 (Gecko) | Pass | Pass | Pass | Saved file |
| Mozilla Firefox 162.0 (Gecko) | Pass | Pass | Pass | Saved file |
| Zen 1.26b (Gecko 162) | Pass | Pass | Pass | Saved file |
| Floorp 12.21.5 (Gecko 162) | Pass | Pass | Pass | Saved file |
| Playwright WebKit 26.5 (WPE, headless) | Pass | Pass | Pass | Saved file |
| Playwright WebKit 26.5 (GTK, headed) | Pass | Pass | Pass | Saved file |
| Ladybird 2026.50.1 (LibWeb/LibJS) | Pass | Pass | Pass | Download handoff Blob |

Each UI test generated a disposable hybrid identity, encrypted and decrypted
196,609 deterministic binary bytes using all three experimental age modes,
and checked the output against the original bytes. The combined mode uses
two independent native age envelopes. The tests opened `out/enclave.html`
directly from disk. Playwright blocked HTTP(S) requests and checked that none
were attempted; Gecko and Ladybird checked page resource entries and Gecko
used an unreachable network proxy. These checks cover application traffic,
not browser telemetry or background networking.

Chromium was initially validated during PR #85 and retested on 2026-12-10
with the cross-browser smoke test in PR #87. The retest used headless
Chromium 158.0.8127.0 and verified hybrid key generation, private key
file download, all three encryption/decryption round trips (byte-for-byte),
and zero HTTP(S) requests from the offline application. This validates
Blink in the tested configuration, not every Chromium-based browser.

Ladybird's WebDriver could not start in the restricted test environment
because Unix-domain socket creation was denied. The actual Ladybird UI was
instead exercised through its local DevTools protocol, including the
download handoff (Blob bytes and filenames, not operating-system file saving).
A separate self-contained page bundled the real `lib/age.ts` adapter and
checked hybrid key generation, all three round trips, incorrect secrets and
tampered ciphertext rejection. All passed. Ladybird emitted some browser
diagnostics (including local-file CSP warnings); the tested application
paths nevertheless worked without changing its CSP or runtime code.
The official Ladybird release archive was verified against its published
SHA-256 digest before use.

## Reproduce

Run from the repository root, with the regular build tools:

    pnpm build
    pnpm verify:build

Use a separately installed Playwright 1.61.0 (maintenance only; no new
application dependency), with its browser binaries installed:

    PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs BROWSER_ENGINE=chromium node scripts/test-age-browser.mjs
    PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs BROWSER_ENGINE=firefox node scripts/test-age-browser.mjs
    PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs BROWSER_ENGINE=webkit node scripts/test-age-browser.mjs
    PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs BROWSER_ENGINE=webkit BROWSER_HEADLESS=false node scripts/test-age-browser.mjs

The headed WebKit test requires a graphical display. The optional
`BROWSER_EXECUTABLE` points to a compatible separately installed browser.

For official Firefox and Gecko forks, install geckodriver separately
(tested with 0.37.1) and run:

    python3 scripts/test-age-gecko.py /path/to/geckodriver /path/to/browser

For Ladybird (run on an isolated test machine with a disposable profile;
never expose the DevTools port to an untrusted network):

    python3 scripts/test-age-ladybird.py /path/to/ladybird

For the additional standalone engine test, using the existing maintenance
esbuild 0.27.2 executable:

    node scripts/build-age-engine-test.mjs /path/to/esbuild /tmp/age-engine-test.html
    /path/to/ladybird --headless=screenshot --screenshot-delay 60 --screenshot-path /tmp/age-engine-test.png --temporary-profile file:///tmp/age-engine-test.html

Read the rendered results or console output; success ends with
`PASS ALL MODES`. The output HTML path must not already exist. Tests use
synthetic data and ephemeral keys only.

## Limits

These are functional smoke tests, not an independent security audit or
a proof of cryptographic security. No native Apple Safari on macOS/iOS,
Orion, Tor Browser, LibreWolf, Google Chrome, Brave, Microsoft Edge,
Vivaldi, Opera, or other unlisted browser/fork was tested directly. WebKit
GTK/WPE results are evidence for the engine, not a guarantee of Safari
compatibility: OS integrations and browser ports differ.
Ladybird remains an evolving browser; successful tests do not establish
its suitability for production or sensitive data. Large-file performance,
mobile memory limits, OS-specific download handling and a full independent
security review remain to be tested.

References:
- https://playwright.dev/docs/browsers
- https://github.com/LadybirdBrowser/ladybird/releases

## v3.1.2 standalone CSP and Unicode follow-up (2026-12-11)

Chromium 158.0.8127.0: the standalone HTML opened over file://, encrypted
and decrypted a synthetic Password-mode file, recovered the exact plaintext
with the explicit NFC option when the entered password used NFD, and
blocked a synthetic unauthorized inline script. No unexpected CSP
violations or HTTP(S) requests occurred in the normal workflow. All three
age modes also passed the existing browser round-trip test byte-for-byte.

Maintenance-only regression command (Playwright installed separately):

    PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs BROWSER_EXECUTABLE=/path/to/chromium node scripts/test-offline-security.mjs

Run after `pnpm build`. Earlier engine results remain historical: Gecko,
WebKit and Ladybird were not retested for this exact revision.
