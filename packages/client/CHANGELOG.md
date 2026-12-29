# @idos-network/client

## 5.0.6

### Patch Changes

- 4f28427: Login and logout with the iframe enclave no longer wait forever on an iframe that is gone or hung. `IframeEnclave.reconfigure` and `IframeEnclave.forgetParentOrigin` reject if the enclave does not answer within 10 seconds. Before, a hung login also blocked every later logout. A logout that times out can be retried. Requests that wait for the user, such as unlock and confirm, still have no timeout.
- Updated dependencies [402ee7c]
  - @idos-network/credentials@4.4.1
  - @idos-network/enclave@3.1.1

## 5.0.5

### Patch Changes

- Updated dependencies [087ae3a]
  - @idos-network/enclave@3.1.0

## 5.0.4

### Patch Changes

- Updated dependencies [4ad41ea]
- Updated dependencies [5d90439]
  - @idos-network/credentials@4.4.0
  - @idos-network/enclave@3.0.7

## 5.0.3

### Patch Changes

- f08aeb5: Fix logout with the iframe enclave. `IframeEnclave.reset` throws, so logout never finished. Logout now calls the new `IframeEnclave.forgetParentOrigin`, which asks the enclave to forget the calling origin: it drops that origin's grant, so the next key use asks the user again, and leaves the stored profile that other sites share in place.
- Updated dependencies [14edd01]
- Updated dependencies [aa1a75a]
- Updated dependencies [7068f4a]
- Updated dependencies [aa1a75a]
  - @idos-network/credentials@4.3.0
  - @idos-network/enclave@3.0.6
  - @idos-network/utils@3.3.1
  - @idos-network/kwil-js@0.2.3
  - @idos-network/kwil-infra@5.1.1

## 5.0.2

### Patch Changes

- Updated dependencies [247fcc7]
  - @idos-network/credentials@4.2.0
  - @idos-network/enclave@3.0.5

## 5.0.1

### Patch Changes

- 406ea59: Build the credential `broader_signature` message locally instead of asking the node for it. The issuer key signed whatever text `credential_broader_message` returned, so a lying node could pick the recipient or get arbitrary text signed. `@idos-network/client`, `@idos-network/issuer` and `@idos-network/mm-operator` no longer call that action.

  New: `prepareCredentialBroaderMessage` and `localCredentialBroaderMessageFor(recipientWallet, chainId)` in `@idos-network/credentials/utils` (byte for byte equal to idos-kwild's `PrepareCredentialBroaderMessage`), `toChecksumAddress` (EIP-55) in `@idos-network/utils/codecs`, and `KwilActionClient.chainId`. If you pass your own `broaderMessageFor`, switch to `localCredentialBroaderMessageFor`; don't sign text fetched from the network.

- Updated dependencies [406ea59]
  - @idos-network/utils@3.3.0
  - @idos-network/credentials@4.1.0
  - @idos-network/kwil-infra@5.1.0
  - @idos-network/enclave@3.0.4

## 5.0.0

### Major Changes

- 729c7d7: Remove the `mm_token` Kwil signer. KGW and kwild no longer accept MetaMask UKYC storage tokens as a login; MM users are now managed only by an MM operator (`idOSMmOperator` in the new `@idos-network/mm-operator` package).

  - `@idos-network/kwil-infra`: removed `createMmTokenAuth`, `isMmTokenAuth`, `mmTokenStorageId` and the `MmTokenAuth`, `MmTokenEnvelope`, `MmTokenPayload` types; `Wallet` and `KwilSignerType` no longer include `MmTokenAuth`. `createKgwAuthenticatedBlobGateway` takes `accessToken?: string` (a UKYC storage token) instead of `mmAuth`. The KGW-authenticated fetch no longer re-logs in when blob-gateway rejects a storage token (`401 MM_TOKEN_INVALID` / `MM_TOKEN_EXPIRED`).
  - Regenerated actions: new `getUserAsMmOperator`, `createUserAsMmOperator`, `getCredentialsAsMmOperator`, `createPreliminaryCredentialAsMmOperator`, `requestUserWipeAsMmOperator`, each taking the user's UKYC storage token as `storage_token`. `upsertWalletAsInserter` no longer accepts `wallet_type: "MM"` (`AddWalletType`), and `not_before` / `not_after` are required again.
  - `@idos-network/client`: an `MmTokenAuth` is no longer a valid signer, and the client never creates `ukyc://` credentials. `removeCredential` rejects `ukyc://` credentials: they go only with a full data wipe.
  - `@idos-network/consumer`: removed `mmAuth` from `idOSConsumer.init`. `rescindSharedCredential` rejects `ukyc://` credentials before calling Kwil.
  - `@idos-network/issuer`: `CredentialByDelegatedWriteGrantBaseParams` no longer has `ukycStorageId`; delegated write grants can't write for MM users.

### Patch Changes

- Updated dependencies [729c7d7]
- Updated dependencies [729c7d7]
  - @idos-network/utils@3.2.0
  - @idos-network/kwil-infra@5.0.0
  - @idos-network/credentials@4.0.1
  - @idos-network/enclave@3.0.3

## 4.0.0

### Major Changes

- 38a1991: Address new `ukyc://` blobs by the sha256 of the ciphertext, so the signed content URI pins the encrypted bytes. Reads of dev credentials whose blob id is still a UUID keep working (size check only).

  `buildPreliminaryIDOSCredential` takes `ukycStorageId` instead of a finished `contentUri`. `createCredentialByDelegatedWriteGrant` drops `originalContentUri` and `copyContentUri`; pass one `ukycStorageId` (omit it to keep IPFS). `mmTokenCredentialContentUri` is removed; `mmTokenStorageId` remains.

  `@idos-network/credentials` signing helpers now take a required `broaderMessageFor: (publicNotesSignature, contentUri) => Promise<string>` callback and are async: `buildSignedCredentialContentReference` and `buildEphemeralSignedCredentialContentReference` return `Promise<SignedCredentialContentReference>`, and `BuildPreliminaryIDOSCredentialArgs` requires `broaderMessageFor`. Fetch the message from the node with `credentialBroaderMessage` from `@idos-network/kwil-infra/actions` (`.then((row) => row.message)`) and `await` the result. `@idos-network/client` and `@idos-network/issuer` supply the callback themselves.

### Patch Changes

- e999de0: Sign credential broader signatures over the message the node returns, and reject adding an MM wallet.
- 1668234: Retry credential blob uploads after a network error, a timeout, or a 408, 429, 500, 502, 503 or 504 from the blob gateway: two retries, 1 s then 2 s apart. Each attempt times out after 150 s. Tune this with the new `uploadRetries`, `uploadRetryDelayMs` and `uploadTimeoutMs` options on `BlobGateway`.

  When the credentials may have been created even though the upload failed, the upload throws `BlobGatewayUploadOutcomeUnknownError` with the affected `credentialIds`. This covers a last attempt that may have reached the gateway, a retry that finds the preliminary credential gone or already finalized, and a success response that is unreadable or reports CIDs that do not match the uploaded bytes. `createCredential` and `requestAccessGrant` then look the credential up by id and read its blob back (60 s deadline), and return normally only if it exists and matches the upload. `BlobGateway.fetchBlob` takes an optional `signal`.

- Updated dependencies [e999de0]
- Updated dependencies [70c9c5d]
- Updated dependencies [1668234]
- Updated dependencies [38a1991]
  - @idos-network/credentials@4.0.0
  - @idos-network/kwil-infra@4.0.0
  - @idos-network/enclave@3.0.2
  - @idos-network/utils@3.1.0

## 3.1.0

### Minor Changes

- 9486131: Add a `claimsFilter` to `filterCredentials()` to match credentials on their claims, self-attested data included, and deprecate `credentialLevelOrHigherFilter`. Re-export the `Claim`, `Claims`, `ClaimSource`, `ClaimSources` and `ClaimRequirements` types.

### Patch Changes

- 5dac941: Look up NEAR profiles by public key so `hasProfile()` finds an existing NEAR user.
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
- Updated dependencies [86303bd]
  - @idos-network/credentials@3.1.0
  - @idos-network/utils@3.0.1
  - @idos-network/kwil-infra@3.0.1
  - @idos-network/enclave@3.0.1

## 3.0.0

### Patch Changes

- Updated dependencies [add7f44]
  - @idos-network/kwil-js@0.2.2
  - @idos-network/kwil-infra@3.0.0
  - @idos-network/enclave@3.0.0
  - @idos-network/credentials@3.0.0
  - @idos-network/utils@3.0.0

## 2.3.0

### Patch Changes

- Updated dependencies [a072d3c]
  - @idos-network/credentials@2.3.0
  - @idos-network/enclave@2.3.0
  - @idos-network/utils@2.3.0
  - @idos-network/kwil-infra@2.3.0

## 2.2.2

### Patch Changes

- e1408a1: Publish via npm trusted publishing (OIDC) with provenance; expand `repository` field in package manifests.
- Updated dependencies [e1408a1]
  - @idos-network/credentials@2.2.2
  - @idos-network/kwil-infra@2.2.2
  - @idos-network/enclave@2.2.2
  - @idos-network/kwil-js@0.2.1
  - @idos-network/utils@2.2.2

## 2.2.1

### Patch Changes

- 7f5a44b: A client returned by `withUserSigner()` (and the logged-in client made from it) now throws once another `withUserSigner()` call or a logout replaces its signer, including through a `kwilClient` or `enclaveProvider` saved before that change. Logging out a stale client no longer clears the newer session or returns a client that can act as it. A logout whose enclave reset fails keeps failing until that reset finishes.
- Updated dependencies [ad3a607]
- Updated dependencies [ed9a1ad]
  - @idos-network/enclave@2.2.1
  - @idos-network/kwil-infra@2.2.1
  - @idos-network/credentials@2.2.1
  - @idos-network/utils@2.2.1

## 2.2.0

### Patch Changes

- 5ac11a5: Stop the iframe enclave client from requesting a remote storage reset. The enclave no longer accepts that message from the embedding page.
- 74180e3: Delete the FaceSign mnemonic when the signer resets, and clear the idOS enclave on logout.
- c27ea68: Use `@idos-network/kwil-js` 0.1.11.
- 3484957: Move `@idos-network/kwil-js` into the monorepo and align it with the other packages.

  - ESM-only build via `tsdown`, tests on `vitest` (was `tsc` + a custom esbuild script and `jest`)
  - Public subpath exports renamed: `@idos-network/kwil-js/dist/api_client/config` -> `/config`, `/dist/core/action` -> `/action`, `/dist/core/database` -> `/database`
  - Removed the deprecated `getSchema`, `deploy`, `drop` and `listDatabases` methods, which only threw
  - Dropped the `jssha`, `long` and `uuid` dependencies in favour of `@noble/hashes` and platform built-ins
  - Integration tests moved to the private `kwil-js-integration` app, which runs them against a live Kwil node outside CI

- Updated dependencies [74180e3]
- Updated dependencies [3ae3d26]
- Updated dependencies [c27ea68]
- Updated dependencies [3484957]
- Updated dependencies [f2dc464]
- Updated dependencies [fba1c60]
- Updated dependencies [56b18ea]
  - @idos-network/kwil-infra@2.2.0
  - @idos-network/kwil-js@0.2.0
  - @idos-network/credentials@2.2.0
  - @idos-network/enclave@2.2.0
  - @idos-network/utils@2.2.0

## 2.1.0

### Minor Changes

- a98e872: Add blob gateway uploads and KGW-authenticated reads for consumer and issuer credential flows.
- e0a220c: Export `toDelegatedWriteGrantBaseParams` so DWG request input maps 1:1 into `createCredentialByDelegatedWriteGrant`. Canonicalize ed25519 signer identifiers and 64-character hexadecimal grantee identifiers to lowercase hex to match kwild `@caller`.

### Patch Changes

- Updated dependencies [e0a220c]
- Updated dependencies [b3ca299]
- Updated dependencies [0dc5952]
  - @idos-network/kwil-infra@2.1.0
  - @idos-network/credentials@2.1.0
  - @idos-network/enclave@2.1.0
  - @idos-network/utils@2.1.0

## 2.0.1

### Patch Changes

- Updated dependencies [1fb5dff]
  - @idos-network/utils@2.0.1
  - @idos-network/credentials@2.0.1
  - @idos-network/enclave@2.0.1
  - @idos-network/kwil-infra@2.0.1

## 2.0.0

### Minor Changes

- 8d06f30: New versioned verifiable credentials support

### Patch Changes

- Updated dependencies [8d06f30]
  - @idos-network/credentials@2.0.0
  - @idos-network/enclave@2.0.0
  - @idos-network/utils@2.0.0
  - @idos-network/kwil-infra@2.0.0

## 1.5.0

### Patch Changes

- Updated dependencies [76fd426]
  - @idos-network/enclave@1.5.0
  - @idos-network/utils@1.5.0
  - @idos-network/credentials@1.5.0
  - @idos-network/kwil-infra@1.5.0

## 1.4.0

### Patch Changes

- Updated dependencies [5e8c407]
  - @idos-network/credentials@1.4.0
  - @idos-network/utils@1.4.0
  - @idos-network/enclave@1.4.0
  - @idos-network/kwil-infra@1.4.0

## 1.3.1

### Patch Changes

- Updated dependencies [565e87c]
  - @idos-network/credentials@1.3.1
  - @idos-network/kwil-infra@1.3.1
  - @idos-network/enclave@1.3.1
  - @idos-network/utils@1.3.1

## 1.3.0

### Minor Changes

- 5afaf1a: Dependency updates

### Patch Changes

- Updated dependencies [5afaf1a]
  - @idos-network/credentials@1.3.0
  - @idos-network/enclave@1.3.0
  - @idos-network/kwil-infra@1.3.0
  - @idos-network/utils@1.3.0

## 1.2.1

### Patch Changes

- Updated dependencies [772319f]
- Updated dependencies [772319f]
  - @idos-network/credentials@1.2.1
  - @idos-network/enclave@1.2.1
  - @idos-network/utils@1.2.1
  - @idos-network/kwil-infra@1.2.1

## 1.2.0

### Patch Changes

- Updated dependencies [a9a7547]
  - @idos-network/kwil-infra@1.2.0
  - @idos-network/enclave@1.2.0
  - @idos-network/credentials@1.2.0
  - @idos-network/utils@1.2.0

## 1.1.1

### Patch Changes

- Updated dependencies [e5df318]
  - @idos-network/utils@1.1.1
  - @idos-network/credentials@1.1.1
  - @idos-network/enclave@1.1.1
  - @idos-network/kwil-infra@1.1.1

## 1.1.0

### Minor Changes

- 867ffcb: Update minor version to deploy

### Patch Changes

- Updated dependencies [867ffcb]
  - @idos-network/credentials@1.1.0
  - @idos-network/enclave@1.1.0
  - @idos-network/kwil-infra@1.1.0
  - @idos-network/utils@1.1.0

## 1.0.0

### Patch Changes

- ad4b090: Release test
- Updated dependencies [ad4b090]
  - @idos-network/kwil-infra@1.0.0
  - @idos-network/enclave@1.0.0
  - @idos-network/utils@1.0.0
  - @idos-network/credentials@1.0.0
