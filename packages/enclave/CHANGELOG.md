# @idos-network/enclave

## 3.1.1

### Patch Changes

- Updated dependencies [402ee7c]
  - @idos-network/credentials@4.4.1

## 3.1.0

### Minor Changes

- 087ae3a: MPC client: add a `retiredNodes` option listing engines that no longer serve the contract. They keep their places in the contract's node list, but the client sends them nothing: their shares are not uploaded, and secrets are rebuilt from the other engines. Each request to an engine now times out after 20 seconds, so an engine that stops answering counts as a missing share instead of holding the whole unlock.

  `downloadSecret` also returns `verified`: whether enough shares came back for an altered one to make reconstruction fail. The enclave accepts an unverified password only when an expected public key is set, so the key it derives is checked.

  The idOS enclave retires one engine per operator on production and playground and rebuilds a password from any 3 shares, so one of the 4 active engines can be down.

## 3.0.7

### Patch Changes

- Updated dependencies [4ad41ea]
- Updated dependencies [5d90439]
  - @idos-network/credentials@4.4.0

## 3.0.6

### Patch Changes

- aa1a75a: Drop dependencies the packages never import: `zod` from credentials and enclave, `@idos-network/kwil-js` from issuer, `tiny-invariant` from utils.
- aa1a75a: Raise dependencies
- Updated dependencies [14edd01]
- Updated dependencies [aa1a75a]
- Updated dependencies [aa1a75a]
  - @idos-network/credentials@4.3.0
  - @idos-network/utils@3.3.1
  - @idos-network/kwil-infra@5.1.1

## 3.0.5

### Patch Changes

- Updated dependencies [247fcc7]
  - @idos-network/credentials@4.2.0

## 3.0.4

### Patch Changes

- Updated dependencies [406ea59]
  - @idos-network/utils@3.3.0
  - @idos-network/credentials@4.1.0
  - @idos-network/kwil-infra@5.1.0

## 3.0.3

### Patch Changes

- Updated dependencies [729c7d7]
- Updated dependencies [729c7d7]
  - @idos-network/utils@3.2.0
  - @idos-network/kwil-infra@5.0.0
  - @idos-network/credentials@4.0.1

## 3.0.2

### Patch Changes

- 70c9c5d: Stop wiping enclave storage when the parent sends a userId or expected public key that doesn't match the stored profile. The enclave now ignores the stored profile and asks the user to unlock. The stored keys and origin grants are only replaced after the user unlocks a different profile.
- Updated dependencies [e999de0]
- Updated dependencies [1668234]
- Updated dependencies [38a1991]
  - @idos-network/credentials@4.0.0
  - @idos-network/kwil-infra@4.0.0
  - @idos-network/utils@3.1.0

## 3.0.1

### Patch Changes

- 86303bd: Check shared storage on every key use, so a live enclave drops its cached key and origin authorizations once another enclave instance expires, resets, or replaces the stored profile.
- Updated dependencies [9486131]
- Updated dependencies [78ad0a9]
- Updated dependencies [b1466c8]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [47c1b10]
- Updated dependencies [dc34ffe]
  - @idos-network/credentials@3.1.0
  - @idos-network/utils@3.0.1
  - @idos-network/kwil-infra@3.0.1

## 3.0.0

### Patch Changes

- @idos-network/kwil-infra@3.0.0
- @idos-network/credentials@3.0.0
- @idos-network/utils@3.0.0

## 2.3.0

### Patch Changes

- Updated dependencies [a072d3c]
  - @idos-network/credentials@2.3.0
  - @idos-network/utils@2.3.0
  - @idos-network/kwil-infra@2.3.0

## 2.2.2

### Patch Changes

- e1408a1: Publish via npm trusted publishing (OIDC) with provenance; expand `repository` field in package manifests.
- Updated dependencies [e1408a1]
  - @idos-network/credentials@2.2.2
  - @idos-network/kwil-infra@2.2.2
  - @idos-network/utils@2.2.2

## 2.2.1

### Patch Changes

- ad3a607: Discard and wipe a cached encryption key when it no longer matches the expected user encryption public key.
- Updated dependencies [ed9a1ad]
  - @idos-network/kwil-infra@2.2.1
  - @idos-network/credentials@2.2.1
  - @idos-network/utils@2.2.1

## 2.2.0

### Patch Changes

- fba1c60: Require origin authorization after a key is derived, and keep the cached profile when that authorization is denied.
- 56b18ea: Forget a cached encryption profile once its remember duration has elapsed, including while the enclave stays open.
- Updated dependencies [74180e3]
- Updated dependencies [3ae3d26]
- Updated dependencies [c27ea68]
- Updated dependencies [3484957]
- Updated dependencies [f2dc464]
- Updated dependencies [56b18ea]
  - @idos-network/kwil-infra@2.2.0
  - @idos-network/credentials@2.2.0
  - @idos-network/utils@2.2.0

## 2.1.0

### Patch Changes

- Updated dependencies [e0a220c]
- Updated dependencies [b3ca299]
- Updated dependencies [0dc5952]
  - @idos-network/kwil-infra@2.1.0
  - @idos-network/credentials@2.1.0
  - @idos-network/utils@2.1.0

## 2.0.1

### Patch Changes

- Updated dependencies [1fb5dff]
  - @idos-network/utils@2.0.1
  - @idos-network/credentials@2.0.1
  - @idos-network/kwil-infra@2.0.1

## 2.0.0

### Patch Changes

- Updated dependencies [8d06f30]
  - @idos-network/credentials@2.0.0
  - @idos-network/utils@2.0.0
  - @idos-network/kwil-infra@2.0.0

## 1.5.0

### Minor Changes

- 76fd426: Upgrade dependencies

### Patch Changes

- Updated dependencies [76fd426]
  - @idos-network/utils@1.5.0
  - @idos-network/credentials@1.5.0
  - @idos-network/kwil-infra@1.5.0

## 1.4.0

### Patch Changes

- Updated dependencies [5e8c407]
  - @idos-network/credentials@1.4.0
  - @idos-network/utils@1.4.0
  - @idos-network/kwil-infra@1.4.0

## 1.3.1

### Patch Changes

- 565e87c: Report test coverage
- Updated dependencies [565e87c]
  - @idos-network/credentials@1.3.1
  - @idos-network/kwil-infra@1.3.1
  - @idos-network/utils@1.3.1

## 1.3.0

### Minor Changes

- 5afaf1a: Dependency updates

### Patch Changes

- Updated dependencies [5afaf1a]
  - @idos-network/credentials@1.3.0
  - @idos-network/kwil-infra@1.3.0
  - @idos-network/utils@1.3.0

## 1.2.1

### Patch Changes

- 772319f: Minor and patch dependency upgrades
- 772319f: Minor and patch dependency upgrades
- Updated dependencies [772319f]
- Updated dependencies [772319f]
  - @idos-network/credentials@1.2.1
  - @idos-network/utils@1.2.1
  - @idos-network/kwil-infra@1.2.1

## 1.2.0

### Patch Changes

- Updated dependencies [a9a7547]
  - @idos-network/kwil-infra@1.2.0
  - @idos-network/credentials@1.2.0
  - @idos-network/utils@1.2.0

## 1.1.1

### Patch Changes

- Updated dependencies [e5df318]
  - @idos-network/utils@1.1.1
  - @idos-network/credentials@1.1.1
  - @idos-network/kwil-infra@1.1.1

## 1.1.0

### Minor Changes

- 867ffcb: Update minor version to deploy

### Patch Changes

- Updated dependencies [867ffcb]
  - @idos-network/credentials@1.1.0
  - @idos-network/kwil-infra@1.1.0
  - @idos-network/utils@1.1.0

## 1.0.0

### Patch Changes

- ad4b090: Release test
- Updated dependencies [ad4b090]
  - @idos-network/kwil-infra@1.0.0
  - @idos-network/utils@1.0.0
  - @idos-network/credentials@1.0.0
