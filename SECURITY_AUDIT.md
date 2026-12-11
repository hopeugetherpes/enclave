# Enclave security review — 2026-12-11

**Baseline:** Enclave v3.1.1, [2485f28f2974093ce0cbddb73b3afec1555881b0](https://github.com/hopeugetherpes/enclave/tree/2485f28f2974093ce0cbddb73b3afec1555881b0) (`main`).
**Remediation:** v3.1.2, submitted alongside this report.
**Method:** Maintainer-requested, AI-assisted engineering review, comparing two earlier reviews with the current source, inspecting application code, dependency manifests, browser-age runtime integration, static build, CI/release controls and public HTTP responses, and executing synthetic tests. This is not a formal independent audit, penetration test, or certification. The previous report remains available [in Git history](https://github.com/hopeugetherpes/enclave/blob/2485f28f2974093ce0cbddb73b3afec1555881b0/SECURITY_AUDIT.md).

## Executive assessment

No critical or high-severity application-level confidentiality or integrity bypass was identified in the reviewed paths. This is a scoped finding, not evidence that none exist. The original filenames leaked by default, legacy output names were unauthenticated, checked-in cryptographic dependencies lacked automated advisory coverage, and secretstream state was not explicitly released. The accompanying changes address these and several defense-in-depth issues without changing existing ciphertext formats or adding runtime dependencies.

The strongest practical use case remains high-entropy password encryption with the verified offline HTML on a trusted device, disconnected from the network. The hybrid age modes remain experimental; PGP encryption is discouraged for long-lived sensitive data in light of uncertainty about classical public-key cryptography. No claim of absolute security or sender authentication is made.

## 1. Scope and threat model

- Reviewed: `app/`, `components/`, `lib/`, `scripts/`, tests, deployment configuration, dependency lockfile, release configuration, browser-age adapter, supplied runtime provenance and selected implementation paths. The Go age v1.4.0 reference code in `upstream/age/` is not executed by the browser; it is not the browser engine. No full independent audit of any upstream primitive, browser, OS, compiler or Go reference was conducted.
- Attacker models: someone who observes or modifies ciphertext and external filename, supplies hostile files/keys, tries offline password guesses, or controls a hosting/deployment path. Malicious local extensions, compromised endpoints, advanced side channels and attacks against the cryptographic assumptions are residual risks.
- No account, upload endpoint, server application, analytics, persistence or runtime API is needed. Static delivery still exposes normal HTTPS metadata to the host. A compromised distributor can change the application and its protections; a CSP delivered by that same distributor cannot establish source authenticity.
- Verified offline builds reduce live-host exposure but do not protect against a compromised browser or operating system, password manager, clipboard, keyboard, disk, cloud-sync or physical attacker.

## 2. Cryptographic architecture

| Mode | Primitives and design | Assessment and limitations |
| --- | --- | --- |
| Password, current | Libsodium 0.8.4 wrapper; Argon2id v1.3, moderate limits (3 operations, 256 MiB); random 16-byte salt; XChaCha20-Poly1305 secretstream; 4 MiB chunks; encrypted metadata | Authentication checks including final tag, full consumption and recovered size. KDF and metadata parameters bounded before allocation. Offline guessing remains possible against weak passwords. No RSA or ECC dependency in this mode. |
| Password, legacy | Argon2id interactive limits; secretstream, 64 MiB chunks; unencrypted JSON metadata | Confidentiality of payload does not authenticate metadata. Decrypt-only compatibility retained; now discards the legacy name and warns. Re-encrypt existing legacy data. |
| PGP | OpenPGP.js 6.3.3; key-specific public-key algorithms; encrypted Enclave metadata and payload | Validates primary key, expiry, revocation and encryption capability; shows fingerprint for out-of-band verification. No sender signature. Classical RSA/ECC confidentiality depends on key/algorithm. Relatively high memory use. |
| Age hybrid key | Native binary age hybrid stanzas, ML-KEM-768 + X25519; Typage 0.3.1 and pinned noble/scure code | Hybrid design is intended to retain confidentiality if one component fails, conditional on correct combiner, implementation and other assumptions. Does not rely on RSA. Accepts only native hybrid stanzas, max 32 recipients and 64 KiB header. |
| Age password | Native age scrypt logN 18 for new ciphertext (roughly 256 MiB), authenticated ChaCha20-Poly1305 encryption | Symmetric only, no ECC/RSA/ML-KEM. Password entropy remains critical; accepted imported scrypt cost bounded above at 18. |
| Age key + password | Two native age envelopes: password inside, hybrid outside | Both secrets needed for plaintext; hybrid-only decryption yields the inner ciphertext. Not a custom combiner or a multi-recipient OR condition. Both layers must authenticate. |

Age is not TutaCrypt or the Go implementation compiled to WebAssembly. The browser uses its own checked-in Typage build, with a released age CLI fixture to check interoperability. PGP encrypted files contain application-specific metadata, not necessarily a directly usable standalone file when decrypted with another tool. Age filenames are external, not encrypted or authenticated. Symmetric cryptography is not automatically compromised by a break of classical RSA/ECC; future attacks on primitives, KDFs or implementation are not excluded.

References: [libsodium secretstream](https://doc.libsodium.org/secret-key_cryptography/secretstream), [libsodium password hashing](https://doc.libsodium.org/password_hashing/default_phf), [OpenPGP RFC 9580](https://www.rfc-editor.org/rfc/rfc9580), [age](https://github.com/FiloSottile/age), [Typage](https://github.com/FiloSottile/typage), [NIST ML-KEM FIPS 203](https://csrc.nist.gov/pubs/fips/203/final).

## 3. Findings and remediation

Severity is contextual, not a CVSS calculation. Fixed means the accompanying source changes implement the stated mitigation; it does not mean all previously downloaded builds have been updated.

| ID / severity | Finding | Status |
| --- | --- | --- |
| E-01 / Medium (privacy) | All modes revealed the original filename in the downloadable ciphertext filename. | Fixed: random 128-bit opaque filename by default, correct extension retained; explicit opt-in to show the original name. Age does not store it internally; keep it separately. |
| E-02 / Medium (integrity) | Legacy plaintext metadata could change a recovered filename without invalidating payload authentication. | Fixed for downloads: discarded name; neutral filename and visible warning. The legacy format itself remains intrinsically unauthenticated for metadata. Synthetic regression confirms original and changed metadata produce the same neutral name. |
| E-03 / Medium (supply chain) | Local browser-age bundle was excluded from pnpm audit and ordinary Dependabot coverage. | Mitigated: exact-version registry advisory query, manifest/package consistency check in CI on PR/push plus weekly schedule and before signed releases. Does not detect unpublished flaws or malicious packages; source/provenance checks remain necessary. |
| E-04 / Low (secret lifetime) | The pinned libsodium wrapper returns a heap-allocated secretstream state pointer, not freed by its push/pull wrappers on FINAL or error. | Fixed: explicit best-effort heap wipe and free in all three current/legacy paths in finally, using the pinned wrapper's low-level module. Its API is not typed by upstream and must be retested after wrapper upgrades. JS and library-internal memory still cannot be guaranteed erased. |
| E-05 / Low (availability) | PGP compressed data could request unrestricted decompression; PGP output metadata could also exceed the receiver's parser constraints in unusual inputs. | Mitigated: explicitly disallow unauthenticated PGP data, bound decompression to 512 MiB per compressed message, validate metadata at encryption in both Password and PGP. Full-file buffering, malicious nested packets and browser memory exhaustion remain possible. |
| E-06 / Low (privacy / usability) | Age's recovered name is based on the external ciphertext name; password complexity indicators can overstate security; PGP secrets could remain in tab state after switching methods; raw errors were logged. | Mitigated: age filename provenance warning including dual mode; entropy guidance; clear private PGP state when switching away; remove raw error logging. Local error messages and JS memory remain. |
| E-07 / Low (CI hardening) | CI, CodeQL and dependency-review checkouts retained Git credentials unnecessarily. | Fixed: persist-credentials disabled. Release already used this restriction. |
| E-08 / Low (deployment) | HTTP CSP configured for generic static hosts allows inline/eval to support the standalone loader; hosted meta restricts it via hashes, but this depends on build and correct delivery. | Build verifies meta hashes; live homepage checked with strict hash-based HTTP CSP. Keep the offline loader's required eval policy isolated from interactive hosted pages; enforce per-route hash headers where supported. Not changed to avoid breaking one-click static export / offline delivery without engine testing. |
| E-09 / Low (hosting privacy) | CDN introduces a bot-management cookie and challenge script independently of the app. | Observed; live homepage policy does not authorize the injected inline challenge. Service-level metadata and cookies remain visible; prefer the signed offline app. |
| E-10 / Informational | Browser resource limits, absent sender auth, ciphertext size and format visibility, weak secrets, unsigned/unverified local artifacts, endpoint compromise, and experimental age engine. | Residual by design; see privacy documentation and recommendations. |

## 4. Privacy and browser security

Application source inspection found no runtime network API calls, analytics, browser storage APIs, raw HTML injection, clipboard integration, or eval in app/components/lib (the separate offline build runner uses eval to execute embedded chunks). React renders data as text. External links use noreferrer/noopener. Downloads sanitize path separators, control/bidi characters and reserved Windows names and force application/octet-stream. Normal browser downloads, OS caches and external filenames still exist; an authenticated file is not necessarily safe to open nor authenticated as originating from a specific person.

Hosted build CSP restricts runtime connections, remote assets, framing via HTTP headers, form submissions and object execution. The same-origin script allowance is not a substitute for trusting the host. Offline HTML embeds scripts and resources and blocks runtime connections; its runner requires unsafe-eval, so verification and offline execution are essential. CSP does not block all possible navigations by malicious code. No new runtime connections or external dependencies were introduced; the new advisory query runs only during maintenance/CI.

## 5. Supply chain and publication

- Next.js 16.5.0, React/React DOM 19.3.1, libsodium-wrappers-sumo 0.8.4, OpenPGP.js 6.3.3, PostCSS 8.5.34; exact pinned direct versions and frozen pnpm lockfile. CI uses Node 24 and pnpm 10.34.5, installs without lifecycle scripts, runs advisory checks, typecheck, regression tests, build and verification. CodeQL and dependency-review workflows use pinned Actions. Local environment used Node 24.24.0 and pnpm 11.25.0 (lockfile unchanged); CI is the canonical pinned toolchain.
- Age runtime: age-encryption 0.3.1; @noble/hashes 2.0.1, @scure/base 2.0.0, @noble/ciphers 2.1.1, @noble/curves 2.0.1, @noble/post-quantum 0.5.3. Source, upstream commit, integrity values and notices are retained locally. Engine SHA-256: `cdf88f0ed301a874d3619c56e2f22cf68eaabfe25393a3ae1575b527cb5bef11`. Rebuild tool exists and is independent of normal builds; byte-for-byte regeneration was not re-executed in this review.
- Full and production npm audits returned zero known advisories. Exact-version checked-in runtime advisory query returned HTTP 200 and an empty object. These results cover published advisories known to the registry on this date, not absence of vulnerabilities. Repository-wide historical secret scanning and GitHub private alert dashboard were not completed.
- The release workflow separates building from signing, has scoped OIDC permissions and verifies the checksum and keyless Sigstore signature before publication. Verify both signature identity and checksum locally; hashes alone do not authenticate a publisher.
- At review time, official website `/enclave.html` returned HTTP 200 with attachment and no-transform, and SHA-256 matched the downloaded v3.1.1 GitHub release HTML exactly: `a1916c4b09f12f06438dee5c132bfd91a5c00dd0d3e8260d9c971af19a617148`. The two earlier reports' unsynchronized artifact concern did not reproduce for v3.1.1. The homepage returned an enforced hash-based script policy, no unsafe-inline/eval for scripts, no-referrer and DENY framing; seven inline application scripts were authorized and one injected CDN challenge was not. Bot-management cookie was present. No full runtime browser trace or independent Sigstore verification was performed in this review.
- v3.1.2 is a security/privacy maintenance release. Automatic GitHub release publication and any separately hosted deployment must be verified independently after merge; the v3.1.1 observations are not evidence of v3.1.2 delivery.

## 6. Verification performed

| Check | Result |
| --- | --- |
| Frozen lockfile install, scripts disabled | Pass |
| pnpm audit, including production-only | 0 known vulnerabilities |
| Exact-version age registry advisory scan | 0 returned advisories |
| TypeScript check | Pass |
| Cryptographic and safety regression tests | 14/14 passed |
| Web static build and portable offline build | Pass |
| Security policy, hash, headers, anti-framing, license and offline checksum checks | Pass |
| Browser harness syntax checks | Pass; browser engines unavailable for a fresh runtime matrix |
| Public site HTTPS response and v3.1.1 offline-download digest | Pass for observed response; provider cookie and blocked challenge noted |

Tests include password round trips, wrong passwords, tampering, truncation, appended data, excessive KDF cost, multi-chunk streams, legacy name substitution, metadata bounds, opaque naming, PGP round trip/fingerprint, age CLI fixture, empty/boundary/multi-chunk round trips, wrong hybrid key, altered header/payload, truncation, unsupported modes, excessive scrypt factor and dual-layer requirements. No real user files or keys were used. Public fixture identity is a documented test key, not a secret.

Local unsigned v3.1.2 build checksum: `ddc98b31194b19a60ae97d84dc2a31cfe219b02c6a0678da78298c57f9e80f6d`. This is build evidence only, not the signed release checksum.

## 7. Remaining work and recommendations

1. Confirm signed v3.1.2 release and synchronize separately hosted web/offline copies; recheck byte hashes and public headers. Use the latest verified release rather than trusting an older mirror.
2. Repeat current browser tests under Chromium, Gecko, WebKit and Ladybird, including failed decryptions and repeated secretstream operations; the earlier browser compatibility report applies to the earlier tested revisions, not this audit.
3. Commission an independent review of Typage/noble hybrid integration, legacy compatibility, upstream library memory behavior and offline loader; add fuzzing/hostile PGP packet tests and tighter resource isolation. Do not remove the Experimental label solely on the basis of AI reviews.
4. Consider true bounded streaming for PGP, worker isolation and explicit cancellation. Avoid treating the current chunked processing as constant-memory end-to-end.
5. Users: use a long unique randomly generated password or verify recipient keys through a trusted channel; keep multiple secure backups of private keys, re-encrypt legacy files, do not open unknown decrypted content, and use the signed offline edition on a trusted device. Do not treat key generation or encryption success as a sender identity guarantee.
6. Maintain private reporting as described in [SECURITY.md](SECURITY.md) and review security after dependency, toolchain, browser or hosting changes.

**Conclusion:** the architecture and tested application paths support local authenticated encryption; the reviewed fixes improve metadata privacy, secret handling and monitoring. This is not an unlimited assurance claim. No automated scan, AI review, or successful test suite can establish immunity to all cryptographic or browser attacks.
