# Redacted interoperability fixtures

Synthetic notebooks generated using the actual Redacted source and local Libsodium runtime:

- `current.encrypted`: `createBackup()` from Redacted commit `4be865a0d9e5bbeb99cc59b2fb8efa8fd2ab370757312de0f2dce74134b6d7c4`.
- `legacy.redacted`: `seal()` and `serializeBackup()` from Redacted commit `c5ea8ef17770d6f0809a0451e3a1e5a223daf536e01463a884f75fa44987c5aa`, revision 5, with a synthetic write capability.

Both contain the same two public test notes, not real user data. The synthetic password is defined in `tests/redacted.test.mjs`, including a decomposed Unicode character. These files contain no real credential, ID or secret; the encrypted synthetic credentials are intentionally excluded from the recovered output.
