# data-dashboard

## 1.5.1

### Patch Changes

- Updated dependencies [402ee7c]
- Updated dependencies [4f28427]
  - @idos-network/credentials@4.4.1
  - @idos-network/client@5.0.6
  - @idos-network/issuer@5.0.6

## 1.5.0

### Minor Changes

- c081394: Remove the developer console (`/developer` pages, its login, keys, journeys, terms and credentials API routes) and the Postgres database it used. The app no longer needs `DATABASE_URL`, `RELAY_URL`, `RELAY_API_KEY`, `PRISMA_FIELD_ENCRYPTION_KEY` or `VITE_DEVELOPER_CONSOLE_IDOS_NODE_URL`.

### Patch Changes

- @idos-network/client@5.0.5
- @idos-network/issuer@5.0.5

## 1.4.16

### Patch Changes

- Updated dependencies [4ad41ea]
- Updated dependencies [5d90439]
  - @idos-network/credentials@4.4.0
  - @idos-network/client@5.0.4
  - @idos-network/consumer@5.0.4
  - @idos-network/issuer@5.0.4

## 1.4.15

### Patch Changes

- 55d991a: Upgrade dependencies

## 1.4.14

### Patch Changes

- 45d59d4: Name the session cookie `__Host-session` when it is Secure, so a sibling subdomain can no longer plant or shadow it (session fixation). Existing sessions are logged out once.
- aa1a75a: Raise dependencies
- Updated dependencies [14edd01]
- Updated dependencies [aa1a75a]
- Updated dependencies [f08aeb5]
- Updated dependencies [aa1a75a]
  - @idos-network/credentials@4.3.0
  - @idos-network/issuer@5.0.3
  - @idos-network/utils@3.3.1
  - @idos-network/client@5.0.3
  - @idos-network/consumer@5.0.3
  - @idos-network/kwil-infra@5.1.1

## 1.4.13

### Patch Changes

- 8a44ca9: Pin the dashboard's and embedded wallet's enclave URLs, idOS node URL and wallet and dashboard origins in source, chosen by the page's hostname, so a Vercel environment variable can no longer change them on a deployed host. On the server, where there is no page hostname, the dashboard still reads its node URLs and `RELAY_URL` from the environment but accepts only idOS's own hosts, and fails closed before any request otherwise.
- 01af44e: Pin each app's Vercel framework, install command and build command in `vercel.json`, and its Node major version in `engines.node`, so these can't be changed in the Vercel project settings. The values are the ones Vercel uses today: `pnpm install`, then the Turborepo build it selects for monorepos, with `--force` so the build never replays cached package builds from Turborepo's shared remote cache, on Node 24 (`idos-enclave` and `embedded-wallet` move from the 22.x project setting to 24.x, the version in `.node-version` that CI runs on).
- e51f520: Turn off FaceSign in the dashboard on every deployed environment, and show a "temporarily unavailable" message on the FaceSign enclave's home page.
- Updated dependencies [247fcc7]
  - @idos-network/credentials@4.2.0
  - @idos-network/client@5.0.2
  - @idos-network/consumer@5.0.2
  - @idos-network/issuer@5.0.2

## 1.4.12

### Patch Changes

- b054e4c: Stop sending PII to sentry (ip address, etc)
- Updated dependencies [406ea59]
  - @idos-network/utils@3.3.0
  - @idos-network/credentials@4.1.0
  - @idos-network/kwil-infra@5.1.0
  - @idos-network/client@5.0.1
  - @idos-network/issuer@5.0.1
  - @idos-network/consumer@5.0.1

## 1.4.11

### Patch Changes

- Updated dependencies [729c7d7]
- Updated dependencies [729c7d7]
  - @idos-network/utils@3.2.0
  - @idos-network/kwil-infra@5.0.0
  - @idos-network/client@5.0.0
  - @idos-network/consumer@5.0.0
  - @idos-network/issuer@5.0.0
  - @idos-network/credentials@4.0.1

## 1.4.10

### Patch Changes

- Updated dependencies [e999de0]
- Updated dependencies [1668234]
- Updated dependencies [38a1991]
  - @idos-network/client@4.0.0
  - @idos-network/consumer@4.0.0
  - @idos-network/credentials@4.0.0
  - @idos-network/issuer@4.0.0
  - @idos-network/kwil-infra@4.0.0
  - @idos-network/utils@3.1.0

## 1.4.9

### Patch Changes

- 9486131: Show a credential's claims, with how each was obtained, instead of its level on the credential card and in the developer console. Older credentials show claims derived from their level.
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [78ad0a9]
- Updated dependencies [b1466c8]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [9486131]
- Updated dependencies [5dac941]
- Updated dependencies [47c1b10]
- Updated dependencies [dc34ffe]
  - @idos-network/client@3.1.0
  - @idos-network/credentials@3.1.0
  - @idos-network/utils@3.0.1
  - @idos-network/kwil-infra@3.0.1
  - @idos-network/consumer@3.1.0
  - @idos-network/issuer@3.1.0

## 1.4.8

### Patch Changes

- @idos-network/client@3.0.0
- @idos-network/consumer@3.0.0
- @idos-network/issuer@3.0.0
- @idos-network/kwil-infra@3.0.0
- @idos-network/credentials@3.0.0
- @idos-network/utils@3.0.0

## 1.4.7

### Patch Changes

- Updated dependencies [a072d3c]
  - @idos-network/credentials@2.3.0
  - @idos-network/client@2.3.0
  - @idos-network/consumer@2.3.0
  - @idos-network/issuer@2.3.0
  - @idos-network/utils@2.3.0
  - @idos-network/kwil-infra@2.3.0

## 1.4.6

### Patch Changes

- Updated dependencies [e1408a1]
  - @idos-network/credentials@2.2.2
  - @idos-network/kwil-infra@2.2.2
  - @idos-network/consumer@2.2.2
  - @idos-network/client@2.2.2
  - @idos-network/issuer@2.2.2
  - @idos-network/utils@2.2.2

## 1.4.5

### Patch Changes

- ecc9b1a: Clear the developer console session whenever the wallet disconnects or switches accounts, and expire it after 24 hours.
- 82e7d3d: Recover the EVM public key from the profile signature so wallet creation no longer fails when the client omits it.
- Updated dependencies [7f5a44b]
- Updated dependencies [ed9a1ad]
  - @idos-network/client@2.2.1
  - @idos-network/kwil-infra@2.2.1
  - @idos-network/consumer@2.2.1
  - @idos-network/issuer@2.2.1
  - @idos-network/credentials@2.2.1
  - @idos-network/utils@2.2.1

## 1.4.4

### Patch Changes

- 2be0e37: Stop sending default PII to Sentry and clear the Sentry user when the wallet disconnects.
- 5c53b0f: Bind add-wallet requests to the current user and require the signed message to match that request.
- 1ca665d: Fix new oxlint
- Updated dependencies [5ac11a5]
- Updated dependencies [74180e3]
- Updated dependencies [3ae3d26]
- Updated dependencies [c27ea68]
- Updated dependencies [3484957]
- Updated dependencies [f2dc464]
- Updated dependencies [56b18ea]
  - @idos-network/client@2.2.0
  - @idos-network/kwil-infra@2.2.0
  - @idos-network/consumer@2.2.0
  - @idos-network/issuer@2.2.0
  - @idos-network/credentials@2.2.0
  - @idos-network/utils@2.2.0

## 1.4.3

### Patch Changes

- Updated dependencies [a98e872]
- Updated dependencies [e0a220c]
- Updated dependencies [b3ca299]
- Updated dependencies [0dc5952]
  - @idos-network/client@2.1.0
  - @idos-network/kwil-infra@2.1.0
  - @idos-network/issuer@2.1.0
  - @idos-network/credentials@2.1.0
  - @idos-network/consumer@2.1.0
  - @idos-network/utils@2.1.0

## 1.4.2

### Patch Changes

- Updated dependencies [1fb5dff]
  - @idos-network/client@2.0.1
  - @idos-network/utils@2.0.1
  - @idos-network/consumer@2.0.1
  - @idos-network/credentials@2.0.1
  - @idos-network/issuer@2.0.1
  - @idos-network/kwil-infra@2.0.1

## 1.4.1

### Patch Changes

- Updated dependencies [8d06f30]
  - @idos-network/consumer@2.0.0
  - @idos-network/client@2.0.0
  - @idos-network/issuer@2.0.0
  - @idos-network/credentials@2.0.0
  - @idos-network/utils@2.0.0
  - @idos-network/kwil-infra@2.0.0

## 1.4.0

### Minor Changes

- 76fd426: Upgrade dependencies

### Patch Changes

- Updated dependencies [76fd426]
  - @idos-network/utils@1.5.0
  - @idos-network/client@1.5.0
  - @idos-network/consumer@1.5.0
  - @idos-network/credentials@1.5.0
  - @idos-network/issuer@1.5.0
  - @idos-network/kwil-infra@1.5.0

## 1.3.2

### Patch Changes

- Updated dependencies [5e8c407]
  - @idos-network/credentials@1.4.0
  - @idos-network/utils@1.4.0
  - @idos-network/client@1.4.0
  - @idos-network/consumer@1.4.0
  - @idos-network/issuer@1.4.0
  - @idos-network/kwil-infra@1.4.0

## 1.3.1

### Patch Changes

- Updated dependencies [565e87c]
  - @idos-network/credentials@1.3.1
  - @idos-network/kwil-infra@1.3.1
  - @idos-network/utils@1.3.1
  - @idos-network/client@1.3.1
  - @idos-network/consumer@1.3.1
  - @idos-network/issuer@1.3.1

## 1.3.0

### Minor Changes

- f0918a7: Add unique indexes for wallet type paired with wallet address and wallet type paired with public key (non-EVM wallets use them to check ownership)

## 1.2.0

### Minor Changes

- 5afaf1a: Dependency updates

### Patch Changes

- Updated dependencies [5afaf1a]
  - @idos-network/client@1.3.0
  - @idos-network/consumer@1.3.0
  - @idos-network/credentials@1.3.0
  - @idos-network/issuer@1.3.0
  - @idos-network/kwil-infra@1.3.0
  - @idos-network/utils@1.3.0

## 1.1.1

### Patch Changes

- 57e7ce9: Revert back chevrotain

## 1.1.0

### Minor Changes

- eb304b7: ENV vars cleanups

## 1.0.3

### Patch Changes

- d0c923e: Small fixes for account creation and AG date formatting.

## 1.0.2

### Patch Changes

- 772319f: Minor and patch dependency upgrades
- 772319f: Minor and patch dependency upgrades
- Updated dependencies [772319f]
- Updated dependencies [772319f]
  - @idos-network/credentials@1.2.1
  - @idos-network/utils@1.2.1
  - @idos-network/client@1.2.1
  - @idos-network/consumer@1.2.1
  - @idos-network/issuer@1.2.1
  - @idos-network/kwil-infra@1.2.1

## 1.0.1

### Patch Changes

- c6aa7e0: Fix developer console idos node (which is different than the current one)

## 1.0.0

### Major Changes

- bf442ef: Adding a developer dashboard

## 0.1.3

### Patch Changes

- Updated dependencies [a9a7547]
  - @idos-network/kwil-infra@1.2.0
  - @idos-network/client@1.2.0
  - @idos-network/issuer@1.2.0
  - @idos-network/credentials@1.2.0
  - @idos-network/utils@1.2.0

## 0.1.2

### Patch Changes

- e5df318: Upgrade dependencies
- Updated dependencies [e5df318]
  - @idos-network/utils@1.1.1
  - @idos-network/client@1.1.1
  - @idos-network/credentials@1.1.1
  - @idos-network/issuer@1.1.1
  - @idos-network/kwil-infra@1.1.1

## 0.1.1

### Patch Changes

- 5e13678: Ignore 404 errors in sentry

## 0.1.0

### Minor Changes

- 867ffcb: Update minor version to deploy

### Patch Changes

- Updated dependencies [867ffcb]
  - @idos-network/client@1.1.0
  - @idos-network/credentials@1.1.0
  - @idos-network/issuer@1.1.0
  - @idos-network/kwil-infra@1.1.0
  - @idos-network/utils@1.1.0

## 0.0.2

### Patch Changes

- Updated dependencies [ad4b090]
  - @idos-network/kwil-infra@1.0.0
  - @idos-network/client@1.0.0
  - @idos-network/issuer@1.0.0
  - @idos-network/utils@1.0.0
  - @idos-network/credentials@1.0.0
