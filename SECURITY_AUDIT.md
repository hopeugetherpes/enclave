# Enclave security review — 2026-12-11

**Baseline:** Enclave v3.1.1, [2485f28f2974093ce0cbddb73b3afec1555881b0](https://github.com/hopeugetherpes/enclave/tree/2485f28f2974093ce0cbddb73b3afec1555881b0) (`main`).
**Disposition:** Documentation-only review. The maintainer elected to retain v3.1.1 unchanged; no application, dependency, configuration, or release changes are included.
**Method:** Maintainer-requested, AI-assisted engineering review, comparing three complementary reviews with the current source, inspecting application code, dependency manifests, browser-age runtime integration, static build, CI/release controls and public HTTP responses, and executing synthetic tests. Complementary AI-assisted review results are identified separately below, rather than represented as tests repeated by the primary review. The previous report remains available [in Git history](https://github.com/hopeugetherpes/enclave/blob/2485f28f2974093ce0cbddb73b3afec1555881b0/SECURITY_AUDIT.md).

## Executive assessment

No critical or high-severity application-level confidentiality or integrity bypass was identified in the reviewed paths. This is a scoped finding, not evidence that none exist. The original filenames leaked by default, legacy output names were unauthenticated, checked-in cryptographic dependencies lacked automated advisory coverage, and secretstream state was not explicitly released. These findings are documented and retained as known limitations or recommendations at the maintainer’s request. No remediation is claimed or included.

The strongest practical use case remains high-entropy password encryption with the verified offline HTML on a trusted device, disconnected from the network. The hybrid age modes remain experimental; PGP encryption is discouraged for long-lived sensitive data in light of uncertainty about classical public-key cryptography. No claim of absolute security or sender authentication is made.

## 1. Scope and threat model

- Reviewed: `app/`, `components/`, `lib/`, `scripts/`, tests, deployment configuration, dependency lockfile, release configuration, browser-age adapter, supplied runtime provenance and selected implementation paths. The Go age v1.4.0 reference code in `upstream/age/` is not executed by the browser; it is not the browser engine. No full independent audit of any upstream primitive, browser, OS, compiler or Go reference was conducted.
- Attacker models: someone who observes or modifies ciphertext and external filename, supplies hostile files/keys, tries offline password guesses, or controls a hosting/deployment path. Malicious local extensions, compromised endpoints, advanced side channels and attacks against the cryptographic assumptions are residual risks.
- No account, upload endpoint, server application, analytics, persistence or runtime API is needed. Static delivery still exposes normal HTTPS metadata to the host. A compromised distributor can change the application and its protections; a CSP delivered by that same distributor cannot establish source authenticity.
- Verified offline builds reduce live-host exposure but do not protect against a compromised browser or operating system, password manager, clipboard, keyboard, disk, cloud-sync or physical attacker.

## 2. Cryptographic architecture

| Mode | Primitives and design | Assessment and limitations |
| --- | --- | --- |
| Password, current | Libsodium 0.8.4 wrapper; Argon2id v1.3, moderate limits (3 operations, 256 MiB); random 16-byte salt; XChaCha20-Poly1305 secretstream; 4 MiB chunks; encrypted metadata | Authentication checks including final tag, full consumption and recovered size. KDF and metadata parameters bounded before allocation. Offline guessing remains possible against weak passwords. Length and composition rules alone do not measure entropy. No RSA or ECC dependency in this mode. |
| Password, legacy | Argon2id interactive limits; secretstream, 64 MiB chunks; unencrypted JSON metadata | Confidentiality of payload does not authenticate metadata. Decrypt-only compatibility retained; the recovered name is sanitized but remains unauthenticated. Re-encrypt existing legacy data. |
| PGP | OpenPGP.js 6.3.3; key-specific public-key algorithms; encrypted Enclave metadata and payload | Validates primary key, expiry, revocation and encryption capability; shows fingerprint for out-of-band verification. No sender signature. Classical RSA/ECC confidentiality depends on key/algorithm. Relatively high memory use. |
| Age hybrid key | Native binary age hybrid stanzas, ML-KEM-768 + X25519; Typage 0.3.1 and pinned noble/scure code | Hybrid design is intended to retain confidentiality if one component fails, conditional on correct combiner, implementation and other assumptions. Does not rely on RSA. Accepts only native hybrid stanzas, max 32 recipients and 64 KiB header. |
| Age password | Native age scrypt logN 18 for new ciphertext (roughly 256 MiB), authenticated ChaCha20-Poly1305 encryption | Symmetric only, no ECC/RSA/ML-KEM. Password entropy remains critical; accepted imported scrypt cost bounded above at 18. |
| Age key + password | Two native age envelopes: password inside, hybrid outside | Both secrets needed for plaintext; hybrid-only decryption yields the inner ciphertext. Not a custom combiner or a multi-recipient OR condition. Both layers must authenticate. |

Age is not TutaCrypt or the Go implementation compiled to WebAssembly. The browser uses its own checked-in Typage build, with a released age CLI fixture to check interoperability. PGP encrypted files contain application-specific metadata, not necessarily a directly usable standalone file when decrypted with another tool. Age filenames are external, not encrypted or authenticated. Symmetric cryptography is not automatically compromised by a break of classical RSA/ECC; future attacks on primitives, KDFs or implementation are not excluded.

References: [libsodium secretstream](https://doc.libsodium.org/secret-key_cryptography/secretstream), [libsodium password hashing](https://doc.libsodium.org/password_hashing/default_phf), [OpenPGP RFC 9580](https://www.rfc-editor.org/rfc/rfc9580), [age](https://github.com/FiloSottile/age), [Typage](https://github.com/FiloSottile/typage), [NIST ML-KEM FIPS 203](https://csrc.nist.gov/pubs/fips/203/final).

## 3. Findings and maintenance decisions

Severity is contextual, not a CVSS calculation. No critical or high severity vulnerability was demonstrated in the reviewed scope. The maintainer elected not to change application code in this revision. The following findings remain documented, not fixed.

| ID / severity | Finding | Status / recommendation |
| --- | --- | --- |
| E-01 / Medium (privacy) | All modes reveal the original filename in the default downloadable ciphertext filename. | Known limitation; rename ciphertext before transferring it. Consider opaque names by default with an explicit original-name option. Age does not store the original name internally. |
| E-02 / Medium (integrity) | Legacy plaintext metadata can change a recovered filename without invalidating payload authentication. | Known legacy limitation. Treat the recovered name as untrusted, verify the intended file type independently, and migrate old files to the current password format. A neutral filename and visible warning would reduce risk. |
| E-03 / Medium (supply chain) | The checked-in browser-age bundle is excluded from pnpm audit and ordinary project Dependabot coverage. | Monitor the pinned versions independently. The review queried exact runtime versions and received no advisories; consider periodic CI advisory checking and reproducibility checks. |
| E-04 / Low (secret lifetime) | The pinned libsodium JavaScript wrapper returns a heap-allocated secretstream state pointer, not freed by its push/pull wrappers on FINAL or error. | Best-effort state erasure and release would improve memory handling. No exploitable external secret disclosure was demonstrated; JavaScript and library-internal memory cannot be guaranteed erased. |
| E-05 / Low (availability) | PGP uses full-file buffering and its default decompression bound is unlimited. Unusually large metadata may also exceed the decryption parser's constraints. | Consider bounded decompression and metadata validation at encryption. Browser memory exhaustion is still possible with any mode. No remote confidentiality bypass demonstrated. |
| E-06 / Low (privacy / usability) | Age's recovered name is based on the external ciphertext name; password complexity indicators are not entropy estimates; private PGP input can remain in tab state when switching methods; errors are logged locally. | Verify filenames, choose high-entropy secrets, clear inputs after use, and consider better UI warnings and secret-state cleanup. No external logging or network disclosure was demonstrated. |
| E-07 / Low (CI hardening) | CI, CodeQL and dependency-review checkouts retain Git credentials unnecessarily. | Consider disabling persisted credentials; workflow permissions are limited and the release checkout already disables persistence. |
| E-08 / Low (deployment) | Generic HTTP CSP permits inline/eval to support the standalone loader; hosted meta restricts it via hashes, but this depends on build and correct delivery. | Build verifies meta hashes; live homepage checked with strict hash-based HTTP CSP. Consider per-route hash headers where supported without breaking offline use. |
| E-09 / Low (hosting privacy) | CDN introduces a bot-management cookie and challenge script independently of the app. | Observed; live homepage policy does not authorize the injected inline challenge. Service-level metadata and cookies remain visible; prefer the signed offline app. |
| E-10 / Informational | Browser resource limits, absent sender authentication, ciphertext size and format visibility, weak secrets, unsigned/unverified local artifacts, endpoint compromise, and experimental age engine. | Residual by design; see privacy documentation and recommendations. |
| E-11 / Low (availability / interoperability) | Visually identical Unicode passphrases may have different UTF-8 byte representations (NFC vs NFD), causing decryption failure when the representation differs. A complementary review reproduced this with the password mode. | Preserve exact passwords; a randomly generated ASCII password avoids this particular ambiguity. Any future normalization change must preserve legacy decryption and be deliberately versioned and tested. Do not silently normalize existing ciphertext passwords. |

## 4. Privacy and browser security

Application source inspection found no runtime network API calls, analytics, browser storage APIs, raw HTML injection, clipboard integration, or eval in app/components/lib (the separate offline build runner uses eval to execute embedded chunks). React renders data as text. External links use noreferrer/noopener. Downloads sanitize path separators, control/bidi characters and reserved Windows names and force application/octet-stream. Normal browser downloads, OS caches and external filenames still exist; an authenticated file is not necessarily safe to open nor authenticated as originating from a specific person.

Hosted build CSP restricts runtime connections, remote assets, framing via HTTP headers, form submissions and object execution. The same-origin script allowance is not a substitute for trusting the host. Offline HTML embeds scripts and resources and blocks runtime connections; its runner requires unsafe-eval, so verification and offline execution are essential. CSP does not block all possible navigations by malicious code. No runtime connections or external dependencies are introduced by this documentation-only revision. The review’s advisory query was executed in the audit environment, not by Enclave.

## 5. Supply chain and publication

- Next.js 16.5.0, React/React DOM 19.3.1, libsodium-wrappers-sumo 0.8.4, OpenPGP.js 6.3.3, PostCSS 8.5.34; exact pinned direct versions and frozen pnpm lockfile. CI uses Node 24 and pnpm 10.34.5, installs without lifecycle scripts, runs advisory checks, typecheck, regression tests, build and verification. CodeQL and dependency-review workflows use pinned Actions. Local environment used Node 24.24.0 and pnpm 11.25.0 (lockfile unchanged); CI is the canonical pinned toolchain.
- Age runtime: age-encryption 0.3.1; @noble/hashes 2.0.1, @scure/base 2.0.0, @noble/ciphers 2.1.1, @noble/curves 2.0.1, @noble/post-quantum 0.5.3. Source, upstream commit, integrity values and notices are retained locally. Engine SHA-256: `cdf88f0ed301a874d3619c56e2f22cf68eaabfe25393a3ae1575b527cb5bef11`. The rebuild tool is independent of normal builds. A complementary review reproduced the browser-age bundle byte for byte (see the verification evidence below); the primary review did not independently repeat that reconstruction.
- Full and production npm audits returned zero known advisories. Exact-version checked-in runtime advisory query returned HTTP 200 and an empty object. These results cover published advisories known to the registry on this date, not absence of vulnerabilities. The primary review did not perform a full historical secret scan or inspect the private GitHub alert dashboard; a complementary review reported historical scanning results below.
- The release workflow separates building from signing, has scoped OIDC permissions and verifies the checksum and keyless Sigstore signature before publication. Verify both signature identity and checksum locally; hashes alone do not authenticate a publisher.
- At review time, official website `/enclave.html` returned HTTP 200 with attachment and no-transform, and SHA-256 matched the downloaded v3.1.1 GitHub release HTML exactly: `a1916c4b09f12f06438dee5c132bfd91a5c00dd0d3e8260d9c971af19a617148`. The two earlier reports' unsynchronized artifact concern did not reproduce for v3.1.1. The homepage returned an enforced hash-based script policy, no unsafe-inline/eval for scripts, no-referrer and DENY framing; seven inline application scripts were authorized and one injected CDN challenge was not. Bot-management cookie was present. No full runtime browser trace or independent Sigstore verification was performed in this review.
- This report does not bump the version, create a release or change the web deployment. The observed v3.1.1 artifact remains the corresponding signed release; separately hosted copies should be checked after future publications.

## 6. Verification performed

| Check | Result |
| --- | --- |
| Frozen lockfile install, scripts disabled | Pass |
| pnpm audit, including production-only | 0 known vulnerabilities |
| Exact-version age registry advisory scan (manual audit query) | 0 returned advisories |
| TypeScript check | Pass |
| Cryptographic and safety regression tests, unmodified v3.1.1 | 10/10 passed |
| Web static build and portable offline build, unmodified v3.1.1 | Pass |
| Security policy, hash, headers, anti-framing, license and offline checksum checks | Pass |
| Public site HTTPS response and v3.1.1 offline-download digest | Pass for observed response; provider cookie and blocked challenge noted |

The baseline test suite includes password round trips, wrong passwords and tampering, filename sanitization, PGP round trip/fingerprint, age CLI fixture, empty/boundary/multi-chunk round trips, wrong hybrid key, altered header/payload, truncation, unsupported modes, excessive scrypt factor and dual-layer requirements. No real user files or keys were used. Public fixture identity is a documented test key, not a secret.

A separate proposed hardening branch was tested (14/14 tests, typecheck, web/offline build, security policy verification), but was not merged at the maintainer’s request. Its tests and mitigations must not be attributed to the published v3.1.1 implementation. No fresh cross-browser runtime matrix was possible in the audit environment; see [browser compatibility](docs/BROWSER_COMPATIBILITY.md) for previously tested revisions.

### Complementary verification evidence (2026-12-11)

A separate AI-assisted security review examined Enclave v3.1.0 at commit [16e586a](https://github.com/hopeugetherpes/enclave/tree/16e586a). Its additional checks are recorded here as **reported results**, not as independently repeated tests or certification. The browser-age runtime and password cryptographic implementation are unchanged between that reviewed commit and the v3.1.1 baseline (verified by source diff).

| Additional check | Reported result |
| --- | --- |
| Source provenance: Typage 0.3.1 | Runtime library sources match upstream commit `38b8b10`; Enclave-specific browser entry point is a re-export. |
| Source provenance: noble/scure packages | Package manifest SHA-512 integrity values match the npm registry; 39 checked-in runtime source files compared byte for byte with their original tarballs. |
| Browser-age reproducibility | `age-engine.mjs` reconstructed using esbuild 0.27.2 and matched the checked-in bundle byte for byte. |
| Go age reference source | `upstream/age/v1.4.0` reported identical to the upstream v1.4.0 tag; not executed in the browser. |
| Git history secret scanning | 139 commits examined; no sensitive file or private secret identified, except documented public test fixtures. |
| Unicode password compatibility | A file encrypted using an NFC passphrase failed to decrypt with its visually identical NFD representation; a reproducible availability limitation, not a confidentiality bypass. |
| Runtime source inspection | No network, storage, dynamic evaluation or `Math.random` API occurrences identified in the checked-in browser-age bundle. |
| Baseline tests and dependency checks | 10/10 tests passed on Node 22.23.5; npm advisory audits returned no known vulnerabilities. The primary review separately built and tested v3.1.1 using Node 24.24.0. |

These observations strengthen confidence in upstream provenance and reproducibility but do not establish that the upstream libraries are free of defects. The additional review did not execute a full production build, fresh browser tests, live HTTP inspection, branch-protection verification or independent Sigstore verification. The primary review's public download and build observations remain the evidence for those checks it actually performed.

The complementary review also highlighted the permissive offline script policy (E-08), predictable passwords satisfying composition rules (E-06), lack of automated bundled dependency surveillance (E-03), CI audit severity thresholds and release-governance hardening. These are defense-in-depth recommendations, not new demonstrated high-severity vulnerabilities. The offline loader's use of dynamic execution currently serves a build-compatibility purpose; removing it requires a separately tested change. No changes to code or release policy are made in this documentation supplement.

## 7. Remaining work and recommendations

1. Keep signed GitHub releases and separately hosted copies synchronized; recheck byte hashes and public headers after future publications. Prefer the verified signed offline release.
2. Repeat current browser tests under Chromium, Gecko, WebKit and Ladybird, including failed decryptions and repeated secretstream operations; the earlier browser compatibility report applies to the previously tested revisions, not new runtime evidence from this audit.
3. Commission an independent review of Typage/noble hybrid integration, legacy compatibility, upstream library memory behavior and offline loader; add fuzzing/hostile PGP packet tests and tighter resource isolation. Do not remove the Experimental label solely on the basis of AI reviews.
4. Consider true bounded streaming for PGP, worker isolation and explicit cancellation. Avoid treating the current chunked processing as constant-memory end-to-end.
5. Users: use a long unique randomly generated password or verify recipient keys through a trusted channel; keep multiple secure backups of private keys, re-encrypt legacy files, do not open unknown decrypted content, and use the signed offline edition on a trusted device. Do not treat key generation or encryption success as a sender identity guarantee.
6. Maintain private reporting as described in [SECURITY.md](SECURITY.md) and review security after dependency, toolchain, browser or hosting changes.

**Conclusion:** the architecture and tested application paths support local authenticated encryption; the review identifies known limitations and defense-in-depth recommendations, without implementing patches. This is not an unlimited assurance claim. No automated scan, AI review, or successful test suite can establish immunity to all cryptographic or browser attacks.

## Follow-up hardening — v3.1.2 (2026-12-11)

The findings above retain their original v3.1.1 audit baseline. This targeted
follow-up addresses two defense-in-depth recommendations, without changing
cryptographic algorithms, ciphertext formats, KDF parameters or dependencies.

- **E-08 (offline script policy):** the standalone build now uses literal
  embedded chunks authorized by SHA-256 CSP hashes rather than an eval-based
  loader. Arbitrary inline scripts and event handlers are prohibited;
  WebAssembly compilation remains permitted for Libsodium, and inline styles
  are retained. The generic Vercel HTTP policy no longer permits JavaScript
  eval; the offline document's stricter meta policy also restricts inline
  scripts. The build rejects missing hashes or unexpected script sources.
- **E-11 (Unicode interoperability):** decryption offers explicit, optional NFC
  and NFD representation choices for non-ASCII file passwords in Password
  and age passphrase modes. Exact input is the default, encryption is
  unchanged, and no automatic retries or PGP passphrase changes occur.
  This is not a forgotten-password recovery mechanism.

Local verification: 11/11 cryptographic tests, typecheck, static and standalone
builds, and security-policy verification passed. Chromium 158.0.8127.0 opened
the standalone HTML from disk, recovered a file using the explicit NFC
choice with NFD input, produced identical plaintext bytes, made no HTTP(S)
requests, and blocked an injected unrecognized inline script; no unexpected
CSP violations occurred. The three age modes also passed the standalone
browser round trips. No fresh Gecko, WebKit or Ladybird runtime tests were
available for this revision. Earlier results are recorded separately in
[browser compatibility](docs/BROWSER_COMPATIBILITY.md).

The other historical recommendations remain unchanged.
