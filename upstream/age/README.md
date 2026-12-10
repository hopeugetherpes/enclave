# Upstream age source

This directory contains an unmodified snapshot of the upstream age Go reference implementation, retained locally for future interoperability and post-quantum integration work.

| Item | Value |
| --- | --- |
| Upstream | https://github.com/FiloSottile/age |
| Release | [v1.4.0](https://github.com/FiloSottile/age/releases/tag/v1.4.0) |
| Upstream commit | `27282b6f4feedd127d810e21e119d1ca61fcbadb` |
| Git source tree | `eeb1456938c1ea82da3c9837d48b859b16f936ff` |
| Snapshot | [v1.4.0/](v1.4.0/) |
| Tracked files | 100 |

The snapshot includes all files tracked at the upstream tag, byte-for-byte, including tests, documentation, build metadata and the upstream license. Git history is not copied, and this is not a fork or a Git submodule.

## Licensing

The upstream source retains its [BSD-3-Clause license](v1.4.0/LICENSE) and copyright notices. The [upstream logos have separate terms](v1.4.0/logo/README.md). Neither Enclave nor this import is endorsed by or affiliated with age. Enclave's CC0 dedication does not apply to third-party material in this snapshot.

## Integration status

age v1.4.0 defaults to hybrid ML-KEM-768 + X25519 key generation. The snapshot is reference source only: it is not compiled, executed or imported by Enclave, and does not change the existing Password or PGP encryption modes. The upstream implementation is Go, not a browser JavaScript library. Go toolchain and module dependencies specified in go.mod/go.sum are not vendored here. A future browser integration must be implemented and tested separately, including interoperability and offline operation.

## Integrity check

From the Enclave repository root:

```sh
git rev-parse HEAD:upstream/age/v1.4.0
```

The expected tree ID is `eeb1456938c1ea82da3c9837d48b859b16f936ff`. Compare it with the original release's Git tree before updating the snapshot.
