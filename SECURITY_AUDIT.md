# Security review — 2026-12-08

**Project:** Enclave v3.0.3  
**Reviewed source:** [`c9a43317f192531aaa81ea180ebbed31705cae94`](https://github.com/hopeugetherpes/enclave/tree/c9a43317f192531aaa81ea180ebbed31705cae94) (`main`)  
**Method:** Maintainer-requested, AI-assisted engineering security review; source inspection, dependency advisory checks, local builds, synthetic cryptographic tests, release metadata and public HTTP response inspection. This is not an independent cryptographic audit, a penetration test, or a guarantee of security.

The [September review and October deployment follow-up](https://github.com/hopeugetherpes/enclave/blob/c9a43317f192531aaa81ea180ebbed31705cae94/SECURITY_AUDIT.md) remain available in Git history.

## Executive summary

The reviewed repository has no open Dependabot alerts and no known vulnerabilities reported by the npm advisory audit. The original security controls remain in place, the static web and portable offline builds succeed, and the cryptographic regression tests pass. No critical or high-severity flaw was identified in the application source within this review's scope.

**Deployment caveat:** the website's downloadable offline HTML is not the same artifact as the current signed GitHub release. The public download still embeds an older Next.js version. The repository and the published website must be evaluated separately. For sensitive files, prefer the verified signed [GitHub release v3.0.3](https://github.com/hopeugetherpes/enclave/releases/tag/v3.0.3) over the website download until publication is synchronized.

## 1. Dependencies and supply chain

| Component | Reviewed version |
| --- | --- |
| Enclave | 3.0.3 |
| Next.js | 16.5.0 |
| React / React DOM | 19.3.1 |
| libsodium-wrappers-sumo | 0.8.4 |
| OpenPGP.js | 6.3.3 |
| PostCSS | 8.5.34 |
| Tailwind CSS | 4.3.5 |
| pnpm | 10.34.5 |
| Node.js (local test) | 24.22.3 |

- Dependabot dashboard: **0 open, 89 closed** on 8 December 2026. Closed alerts are a historical count, not necessarily distinct vulnerabilities or proof that every alert was fixed rather than dismissed.
- `pnpm audit --json`: zero known vulnerabilities across all severities (147 dependency entries reported by the audit).
- `pnpm audit --prod --json`: zero known vulnerabilities across all severities (105 dependency entries reported).
- The pinned pnpm version and frozen lockfile were used for installation with lifecycle scripts disabled. Direct dependency versions are explicit. The lockfile resolves transitive dependencies with integrity information.
- CI, CodeQL, dependency review, automated updates, and release signing remain configured. The active main-branch ruleset requires pull requests and the three checks, blocks deletion and non-fast-forward updates, but does not require an approving reviewer. An independent reviewer is recommended for cryptographic and publishing changes.
- GitHub Actions use full commit SHAs. The build job has read-only repository permissions; signing/publishing is separated into a job with write and OIDC permissions. On the reviewed commit, [CI](https://github.com/hopeugetherpes/enclave/actions/runs/48134315202), [CodeQL](https://github.com/hopeugetherpes/enclave/actions/runs/48134315498), and the [release workflow](https://github.com/hopeugetherpes/enclave/actions/runs/48134491277) completed successfully. A successful CodeQL run is not proof of an empty alert inventory.

Advisory databases do not cover undisclosed vulnerabilities, all malicious packages, all runtime behavior, or every possible supply-chain attack. See [Dependabot limitations](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependabot-alerts).

## 2. Cryptographic architecture

| Control | Assessment |
| --- | --- |
| Password encryption | Libsodium XChaCha20-Poly1305 authenticated secretstream, 256-bit derived key, random 16-byte salt and library-generated stream header. |
| Key derivation | Argon2id v1.3, moderate limits: 3 operations and 268,435,456 bytes (256 MiB) for newly encrypted files; input parameters are bounded during decryption. |
| File format | Current format encrypts and authenticates metadata and payload; processes payload in 4 MiB chunks; validates final-stream tag, recovered length and full ciphertext consumption. |
| Legacy compatibility | Older password files remain decryptable using the historical interactive Argon2id parameters and 64 MiB chunks. Their plaintext metadata is neither confidential nor authenticated. |
| OpenPGP | OpenPGP.js performs recipient-key encryption; public-key validation checks primary key validity, revocation, expiry and encryption capability. Fingerprints are displayed for out-of-band verification. Algorithm strength depends on the recipient key and library negotiation. No signing or sender authentication is provided. |
| Plaintext handling | Recovered filenames are sanitized and plaintext downloads use `application/octet-stream`. Key and plaintext buffer zeroization is best-effort, not a guarantee of memory erasure. |

This is source-level validation of the use of established primitives, not an audit of Libsodium, OpenPGP.js or their underlying implementations. Enclave password mode uses XChaCha20-Poly1305, not AES-256-GCM. It makes no claim of post-quantum security for conventional OpenPGP keys.

References: [Libsodium secretstream](https://doc.libsodium.org/secret-key_cryptography/secretstream), [Libsodium password hashing](https://doc.libsodium.org/password_hashing/default_phf), [OpenPGP.js](https://github.com/openpgpjs/openpgpjs).

## 3. Privacy, browser isolation and deployment

Source inspection found no application-level uploads, analytics, account/database backend, runtime API connections, browser-storage or cookie writes, or direct DOM HTML injection. The frontend is a static Next.js export. Hosted HTML receives a hash-based CSP; the portable edition embeds runtime resources and blocks network connections with `connect-src 'none'`. It currently needs inline JavaScript evaluation for the embedded Next.js loader.

A public HTTPS GET/HEAD check on 8 December confirmed that the hosted homepage now serves a network-denying CSP, HSTS, anti-framing (`frame-ancestors 'none'` and `X-Frame-Options: DENY`), MIME-sniffing protection, no-referrer, permissions, opener and resource isolation headers. The three application inline scripts matched their authorized CSP hashes. A separate hosting-provider challenge script was present but not authorized by that strict policy. A Cloudflare bot-management cookie was also observed. These provider-level behaviors are distinct from Enclave's application code and should be disclosed; the live host can observe ordinary connection metadata. External links can still initiate navigation.

### Publication consistency

| Artifact | Observed state |
| --- | --- |
| Current source | Next.js 16.5.0; local build and export checks passed. |
| [GitHub v3.0.3](https://github.com/hopeugetherpes/enclave/releases/tag/v3.0.3) | Built from `5aaedd05247af39838d05d45f30527380c6a1c01`; only the Safari documentation changed between that commit and the reviewed source. Release lists the HTML, checksum and Sigstore bundle. Downloaded HTML SHA-256 matched the published checksum and GitHub asset digest. |
| Website offline download | Next.js 16.4.2 identified in the downloaded bundle. SHA-256 differs from the release. Source-to-publication equivalence is not established. |

Published release HTML SHA-256:

`3f85f347d178d36572f9e055641546ff80757f45e39c053489aa64803cda0f86`

The Sigstore bundle was downloaded and its asset digest matched GitHub metadata. Independent certificate/transparency-log verification was not performed locally in this review; users should execute the documented verification command in the release notes before trusting the artifact. A matching checksum alone does not establish authenticity. See [Sigstore verification](https://docs.sigstore.dev/cosign/verifying/verify/).

## 4. Findings and residual risk

Severity here reflects Enclave's threat model, not an upstream CVSS score or proof of exploitation.

| Priority | Finding | Status / recommendation |
| --- | --- | --- |
| Medium | Website publication is behind the reviewed repository and signed release. The old Next.js version is covered by seven moderate npm advisories (primarily server/cache/image/Edge features). Their applicability to Enclave's static export was not demonstrated. | Open: rebuild and synchronize the hosted and offline artifacts; verify public response headers and downloaded hashes after publication. |
| Medium | Original filenames are encrypted inside the current ciphertext, but the default downloaded ciphertext name still includes the sanitized original filename plus `.encrypted`. | Open: rename files before sharing if filename confidentiality matters; consider an optional opaque filename. |
| Medium | Legacy file metadata is unauthenticated: the review reproduced a changed recovered filename with intact, authenticated plaintext using a synthetic file. | Inherent to legacy format. Treat recovered legacy names as untrusted; migrate old files to the current format. |
| Low | Hosting-provider bot management adds a cookie and a challenge script; privacy claims must distinguish application behavior from infrastructure behavior. | Open: assess provider configuration and document observed behavior; do not weaken CSP to enable challenge scripts without a separate review. |
| Low | The checked DMARC TXT names for `anatole.co` and `enclave.anatole.co` returned NXDOMAIN via public DNS resolution. | Separate mail/DNS issue, not a cryptography vulnerability. Inventory mail senders and alignment before adopting an appropriate policy. |
| Informational | Browser memory exhaustion, malformed or unusually large input, weak user-chosen passwords, compromised recipient keys, and runtime copies of sensitive data remain possible. | Prefer supported desktop browsers and high-entropy passwords; use verified offline HTML on a trusted device. Consider bounded streaming for PGP and worker isolation. |

Additionally, ciphertext length can reveal approximate file size; format markers and ordinary PGP packet metadata remain visible. Authenticated decryption does not prove sender identity or that recovered content is safe. JavaScript strings cannot reliably be erased, and browser extensions, operating systems, clipboard tools and the downloaded HTML itself remain in the trust boundary. No password recovery or escrow exists.

The seven upstream advisories for Next.js 16.4.2 are [GHSA-mfr8-8qww-v76h](https://github.com/advisories/GHSA-mfr8-8qww-v76h), [GHSA-vc7v-qv4w-wrv8](https://github.com/advisories/GHSA-vc7v-qv4w-wrv8), [GHSA-7qx7-33qx-rqx2](https://github.com/advisories/GHSA-7qx7-33qx-rqx2), [GHSA-f3mh-rxg3-f5g2](https://github.com/advisories/GHSA-f3mh-rxg3-f5g2), [GHSA-pc58-hwjq-p385](https://github.com/advisories/GHSA-pc58-hwjq-p385), [GHSA-rhh4-g77r-r9qj](https://github.com/advisories/GHSA-rhh4-g77r-r9qj), and [GHSA-vvgp-ww4w-46vf](https://github.com/advisories/GHSA-vvgp-ww4w-46vf). The reviewed repository uses 16.5.0, outside these affected ranges.

## 5. Verification evidence

Local checks executed against the reviewed source (all repository files matched their Git blob hashes):

| Check | Result |
| --- | --- |
| Frozen lockfile install, scripts disabled | Pass |
| Full and production npm advisory audits | 0 known vulnerabilities |
| TypeScript check | Pass |
| Existing cryptographic regression suite | 4/4 passed |
| Additional synthetic checks | Empty file and multi-chunk round trips; rejection of truncated and trailing ciphertext; excessive KDF parameter rejection; legacy compatibility and metadata caveat; wrong PGP passphrase and tampered PGP ciphertext rejection — all expected results observed |
| Production static web and portable offline build | Pass |
| Export verification: CSP hashes, HTTP header configuration, anti-framing, offline SHA-256 | Pass |
| Downloaded current GitHub release checksum | Pass |
| Independent Sigstore verification / full browser-engine interoperability / runtime network capture | Not performed |

No real user files or keys were used. This review did not re-scan the complete Git history for secrets, perform a formal third-party audit, fuzz all parsers, or test all browsers. The local build was not deployed and no source, dependency, release, or production configuration changes are part of this documentation-only update.

## Conclusion

The current repository demonstrates a maintained security posture and the tested cryptographic workflows behave as expected. The most actionable outstanding issue is deployment synchronization. Continue reviewing new advisories, retest both editions after framework upgrades, preserve the signed release workflow, and seek independent cryptographic review before making high-assurance claims.
