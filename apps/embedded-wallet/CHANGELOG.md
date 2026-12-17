# embedded-wallet

## 0.4.14

### Patch Changes

- 13fa168: Drop facesign connector
- aa1a75a: Raise dependencies
- Updated dependencies [aa1a75a]
- Updated dependencies [aa1a75a]
  - @idos-network/utils@3.3.1
  - @idos-network/kwil-infra@5.1.1

## 0.4.13

### Patch Changes

- 8a44ca9: Pin the dashboard's and embedded wallet's enclave URLs, idOS node URL and wallet and dashboard origins in source, chosen by the page's hostname, so a Vercel environment variable can no longer change them on a deployed host. On the server, where there is no page hostname, the dashboard still reads its node URLs and `RELAY_URL` from the environment but accepts only idOS's own hosts, and fails closed before any request otherwise.
- 01af44e: Pin each app's Vercel framework, install command and build command in `vercel.json`, and its Node major version in `engines.node`, so these can't be changed in the Vercel project settings. The values are the ones Vercel uses today: `pnpm install`, then the Turborepo build it selects for monorepos, with `--force` so the build never replays cached package builds from Turborepo's shared remote cache, on Node 24 (`idos-enclave` and `embedded-wallet` move from the 22.x project setting to 24.x, the version in `.node-version` that CI runs on).

## 0.4.12

### Patch Changes

- Updated dependencies [406ea59]
  - @idos-network/utils@3.3.0
  - @idos-network/kwil-infra@5.1.0

## 0.4.11

### Patch Changes

- Updated dependencies [729c7d7]
- Updated dependencies [729c7d7]
  - @idos-network/utils@3.2.0
  - @idos-network/kwil-infra@5.0.0

## 0.4.10

### Patch Changes

- Updated dependencies [e999de0]
- Updated dependencies [1668234]
- Updated dependencies [38a1991]
  - @idos-network/kwil-infra@4.0.0
  - @idos-network/utils@3.1.0

## 0.4.9

### Patch Changes

- Updated dependencies [78ad0a9]
- Updated dependencies [b1466c8]
- Updated dependencies [47c1b10]
- Updated dependencies [dc34ffe]
  - @idos-network/utils@3.0.1
  - @idos-network/kwil-infra@3.0.1

## 0.4.8

### Patch Changes

- @idos-network/kwil-infra@3.0.0
- @idos-network/utils@3.0.0

## 0.4.7

### Patch Changes

- @idos-network/utils@2.3.0
- @idos-network/kwil-infra@2.3.0

## 0.4.6

### Patch Changes

- Updated dependencies [e1408a1]
  - @idos-network/kwil-infra@2.2.2
  - @idos-network/utils@2.2.2

## 0.4.5

### Patch Changes

- Updated dependencies [ed9a1ad]
  - @idos-network/kwil-infra@2.2.1
  - @idos-network/utils@2.2.1

## 0.4.4

### Patch Changes

- 5c53b0f: Bind add-wallet requests to the current user and require the signed message to match that request.
- Updated dependencies [74180e3]
- Updated dependencies [3ae3d26]
- Updated dependencies [c27ea68]
- Updated dependencies [3484957]
- Updated dependencies [56b18ea]
  - @idos-network/kwil-infra@2.2.0
  - @idos-network/utils@2.2.0

## 0.4.3

### Patch Changes

- Updated dependencies [e0a220c]
  - @idos-network/kwil-infra@2.1.0
  - @idos-network/utils@2.1.0

## 0.4.2

### Patch Changes

- Updated dependencies [1fb5dff]
  - @idos-network/utils@2.0.1
  - @idos-network/kwil-infra@2.0.1

## 0.4.1

### Patch Changes

- @idos-network/utils@2.0.0
- @idos-network/kwil-infra@2.0.0

## 0.4.0

### Minor Changes

- 76fd426: Upgrade dependencies

### Patch Changes

- Updated dependencies [76fd426]
  - @idos-network/utils@1.5.0
  - @idos-network/kwil-infra@1.5.0

## 0.3.2

### Patch Changes

- Updated dependencies [5e8c407]
  - @idos-network/utils@1.4.0
  - @idos-network/kwil-infra@1.4.0

## 0.3.1

### Patch Changes

- Updated dependencies [565e87c]
  - @idos-network/kwil-infra@1.3.1
  - @idos-network/utils@1.3.1

## 0.3.0

### Minor Changes

- 5afaf1a: Dependency updates

### Patch Changes

- Updated dependencies [5afaf1a]
  - @idos-network/kwil-infra@1.3.0
  - @idos-network/utils@1.3.0

## 0.2.1

### Patch Changes

- c07a201: Disable coinbase and fix b58 version compatible with vite

## 0.2.0

### Minor Changes

- eb304b7: ENV vars cleanups

## 0.1.3

### Patch Changes

- 772319f: Minor and patch dependency upgrades
- 772319f: Minor and patch dependency upgrades
- Updated dependencies [772319f]
- Updated dependencies [772319f]
  - @idos-network/utils@1.2.1
  - @idos-network/kwil-infra@1.2.1

## 0.1.2

### Patch Changes

- Updated dependencies [a9a7547]
  - @idos-network/kwil-infra@1.2.0
  - @idos-network/utils@1.2.0

## 0.1.1

### Patch Changes

- Updated dependencies [e5df318]
  - @idos-network/utils@1.1.1
  - @idos-network/kwil-infra@1.1.1

## 0.1.0

### Minor Changes

- 867ffcb: Update minor version to deploy

### Patch Changes

- Updated dependencies [867ffcb]
  - @idos-network/kwil-infra@1.1.0
  - @idos-network/utils@1.1.0

## 0.0.1

### Patch Changes

- Updated dependencies [ad4b090]
  - @idos-network/kwil-infra@1.0.0
  - @idos-network/utils@1.0.0
