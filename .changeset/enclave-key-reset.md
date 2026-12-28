---
"@idos-network/enclave": minor
"@idos-network/client": minor
"idos-enclave": patch
---

Set up a new encryption key when none is stored.

- An MPC unlock that finds no shares under the profile's id throws `EncryptionKeyNotStoredError` instead of a generic error. Shares that derive another key than the profile's throw `EncryptionKeyMismatchError`. Use `isEncryptionKeyResetError` to recognize both, also after they cross the iframe (it compares messages). The client re-exports all three.
- New `resetUserEncryptionProfile()` creates a key for an existing MPC profile: a new password, stored under the profile's id, and the new public key it returns, for the profile's inserter to write. It never overwrites stored shares: when they exist, it returns the key they derive, so an interrupted reset can finish. The iframe enclave asks the user to confirm with its button first.
- After storing an MPC password, for a new profile or a reset, the enclave reads it back under the profile's id and checks it before using it.
