# idos-enclave

## 0.4.14

### Patch Changes

- @idos-network/enclave@3.1.1

## 0.4.13

### Patch Changes

- 087ae3a: MPC client: add a `retiredNodes` option listing engines that no longer serve the contract. They keep their places in the contract's node list, but the client sends them nothing: their shares are not uploaded, and secrets are rebuilt from the other engines. Each request to an engine now times out after 20 seconds, so an engine that stops answering counts as a missing share instead of holding the whole unlock.

  `downloadSecret` also returns `verified`: whether enough shares came back for an altered one to make reconstruction fail. The enclave accepts an unverified password only when an expected public key is set, so the key it derives is checked.

  The idOS enclave retires one engine per operator on production and playground and rebuilds a password from any 3 shares, so one of the 4 active engines can be down.

- Updated dependencies [087ae3a]
  - @idos-network/enclave@3.1.0

## 0.4.12

### Patch Changes

- @idos-network/enclave@3.0.7

## 0.4.11

### Patch Changes

- aa1a75a: Raise dependencies
- Updated dependencies [aa1a75a]
- Updated dependencies [aa1a75a]
  - @idos-network/enclave@3.0.6
  - @idos-network/utils@3.3.1

## 0.4.10

### Patch Changes

- 8643431: Pin the FaceSign service URLs, allowed origins, FaceTec settings and MPC configuration in source, chosen by the page's hostname, so a Vercel environment variable can no longer change them on a deployed host. The FaceSign handoff store only accepts the idOS Upstash host; the dev server may also use a Redis REST endpoint on loopback. Production FaceSign no longer accepts staging and playground origins.
- 01af44e: Pin each app's Vercel framework, install command and build command in `vercel.json`, and its Node major version in `engines.node`, so these can't be changed in the Vercel project settings. The values are the ones Vercel uses today: `pnpm install`, then the Turborepo build it selects for monorepos, with `--force` so the build never replays cached package builds from Turborepo's shared remote cache, on Node 24 (`idos-enclave` and `embedded-wallet` move from the 22.x project setting to 24.x, the version in `.node-version` that CI runs on).
- Updated dependencies [247fcc7]
  - @idos-network/credentials@4.2.0
  - @idos-network/enclave@3.0.5

## 0.4.9

### Patch Changes

- Updated dependencies [406ea59]
  - @idos-network/utils@3.3.0
  - @idos-network/credentials@4.1.0
  - @idos-network/enclave@3.0.4

## 0.4.8

### Patch Changes

- Updated dependencies [729c7d7]
  - @idos-network/utils@3.2.0
  - @idos-network/credentials@4.0.1
  - @idos-network/enclave@3.0.3

## 0.4.7

### Patch Changes

- 78a3173: Drop origin authorizations stored before origin confirmation was required, so those sites have to ask again. New authorizations expire after 30 days, and the prompt now says how long the grant is remembered.

  The unlock, confirm and backup buttons no longer stack a click handler per request, so one click opens one dialog.

- 70c9c5d: Stop wiping enclave storage when the parent sends a userId or expected public key that doesn't match the stored profile. The enclave now ignores the stored profile and asks the user to unlock. The stored keys and origin grants are only replaced after the user unlocks a different profile.
- Updated dependencies [e999de0]
- Updated dependencies [70c9c5d]
- Updated dependencies [1668234]
- Updated dependencies [38a1991]
  - @idos-network/credentials@4.0.0
  - @idos-network/enclave@3.0.2
  - @idos-network/utils@3.1.0

## 0.4.6

### Patch Changes

- dc34ffe: Update DOMPurify to a release that closes the template and in-place sanitizer bypasses.
- 86303bd: Check shared storage on every key use, so a live enclave drops its cached key and origin authorizations once another enclave instance expires, resets, or replaces the stored profile.
- Updated dependencies [9486131]
- Updated dependencies [78ad0a9]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [86303bd]
  - @idos-network/credentials@3.1.0
  - @idos-network/utils@3.0.1
  - @idos-network/enclave@3.0.1

## 0.4.5

### Patch Changes

- @idos-network/enclave@3.0.0
- @idos-network/credentials@3.0.0
- @idos-network/utils@3.0.0

## 0.4.4

### Patch Changes

- Updated dependencies [a072d3c]
  - @idos-network/credentials@2.3.0
  - @idos-network/enclave@2.3.0
  - @idos-network/utils@2.3.0

## 0.4.3

### Patch Changes

- Updated dependencies [e1408a1]
  - @idos-network/credentials@2.2.2
  - @idos-network/enclave@2.2.2
  - @idos-network/utils@2.2.2

## 0.4.2

### Patch Changes

- Updated dependencies [ad3a607]
  - @idos-network/enclave@2.2.1
  - @idos-network/credentials@2.2.1
  - @idos-network/utils@2.2.1

## 0.4.1

### Patch Changes

- Updated dependencies [f2dc464]
- Updated dependencies [fba1c60]
- Updated dependencies [56b18ea]
  - @idos-network/credentials@2.2.0
  - @idos-network/enclave@2.2.0
  - @idos-network/utils@2.2.0

## 0.4.0

### Minor Changes

- 4543af6: Ensure the parent window is still the expected embedder before responding.

### Patch Changes

- Updated dependencies [b3ca299]
- Updated dependencies [0dc5952]
  - @idos-network/credentials@2.1.0
  - @idos-network/enclave@2.1.0
  - @idos-network/utils@2.1.0

## 0.3.2

### Patch Changes

- Updated dependencies [1fb5dff]
- Updated dependencies [1fb5dff]
  - @idos-network/utils@2.0.1
  - @idos-network/credentials@2.0.1
  - @idos-network/enclave@2.0.1

## 0.3.1

### Patch Changes

- Updated dependencies [8d06f30]
  - @idos-network/credentials@2.0.0
  - @idos-network/enclave@2.0.0
  - @idos-network/utils@2.0.0

## 0.3.0

### Minor Changes

- 76fd426: Upgrade dependencies

### Patch Changes

- Updated dependencies [76fd426]
  - @idos-network/enclave@1.5.0
  - @idos-network/utils@1.5.0
  - @idos-network/credentials@1.5.0

## 0.2.2

### Patch Changes

- Updated dependencies [5e8c407]
  - @idos-network/credentials@1.4.0
  - @idos-network/utils@1.4.0
  - @idos-network/enclave@1.4.0

## 0.2.1

### Patch Changes

- Updated dependencies [565e87c]
  - @idos-network/credentials@1.3.1
  - @idos-network/enclave@1.3.1
  - @idos-network/utils@1.3.1

## 0.2.0

### Minor Changes

- 5afaf1a: Dependency updates

### Patch Changes

- Updated dependencies [5afaf1a]
  - @idos-network/credentials@1.3.0
  - @idos-network/enclave@1.3.0
  - @idos-network/utils@1.3.0

## 0.1.5

### Patch Changes

- 772319f: Minor and patch dependency upgrades
- 772319f: Minor and patch dependency upgrades
- Updated dependencies [772319f]
- Updated dependencies [772319f]
  - @idos-network/credentials@1.2.1
  - @idos-network/enclave@1.2.1
  - @idos-network/utils@1.2.1

## 0.1.4

### Patch Changes

- @idos-network/enclave@1.2.0
- @idos-network/credentials@1.2.0
- @idos-network/utils@1.2.0

## 0.1.3

### Patch Changes

- Updated dependencies [e5df318]
  - @idos-network/utils@1.1.1
  - @idos-network/credentials@1.1.1
  - @idos-network/enclave@1.1.1

## 0.1.2

### Patch Changes

- Updated dependencies [867ffcb]
  - @idos-network/credentials@1.1.0
  - @idos-network/enclave@1.1.0
  - @idos-network/utils@1.1.0

## 0.1.1

### Patch Changes

- Updated dependencies [ad4b090]
  - @idos-network/enclave@1.0.0
  - @idos-network/utils@1.0.0
  - @idos-network/credentials@1.0.0
