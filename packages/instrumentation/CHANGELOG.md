# @idos-network/instrumentation

## 3.1.1

### Patch Changes

- aa1a75a: Raise dependencies

## 3.1.0

### Minor Changes

- 729c7d7: New package `@idos-network/mm-operator` with `idOSMmOperator`: the MM operator creates MetaMask users, reads and writes their `ukyc://` credentials through blob-gateway, and wipes them (`getUser`, `createUser`, `getCredentials`, `createCredential`, `getCredentialContent`, `requestUserWipe`, `wipeUser`). It signs Kwil calls with the operator's ed25519 key and reaches blob-gateway with a KGW session of the same key. Every method also takes the user's UKYC storage token, which kwild verifies in each MM operator action and blob-gateway on each blob request: `getUser(storageToken)`, `createUser({ id, recipientEncryptionPublicKey, walletId, storageToken })`, `getCredentials({ userId, storageToken })`, `requestUserWipe({ userId, deleteToken })`. A user's credentials all live in one UKYC storage (the first credential's); tokens for another storage are refused. Kwil token rejections surface as `idOSMmOperatorError` codes `STORAGE_TOKEN_INVALID`, `STORAGE_TOKEN_USER_MISMATCH` and `STORAGE_MISMATCH`. See the package README. `@idos-network/instrumentation` traces it as the `@idos-network/mm-operator` module.

  `@idos-network/utils/blob-gateway`: `BlobGateway.deleteStorage()` (`DELETE /blob/v1/storage`, the MM user wipe), `decodeUkycStorageToken()`, `BLOB_GATEWAY_MM_ERROR_CODES` / `BlobGatewayMmErrorCode` (including `WIPE_STORAGE_MISMATCH`), `isBlobGatewayStorageTokenError()` and `isBlobGatewayUserWipeInProgressError()`. `requireAccessTokenForUkycContent` is deprecated.

  The MM operator views (`getUser`, `getCredentials`, `getCredentialContent`) reject a bad token instead of returning no rows: Kwil reports a failing view action in the call response's `error` field, which `KwilActionClient.call` ignored. `KwilActionClient` has a new opt-in `throwOnCallError` property (default `false`, other callers are unchanged) that makes `call` throw `KwilCallError`; `idOSMmOperator` sets it. `@idos-network/utils/blob-gateway`: `decodeUkycStorageToken()` and `BlobGateway` accept a storage token with an `AccessToken ` / `Bearer ` prefix (new `normalizeUkycStorageToken()`) and send a single `AccessToken ` prefix.

## 3.0.0

### Major Changes

- 67e82a7: Upgrade to OpenTelemetry JS SDK 3.x: `@opentelemetry/instrumentation` 0.300.x, which requires `@opentelemetry/api` >=1.10.0 and Node.js >=22.15.0. Tests and docs now use `@opentelemetry/sdk-trace` instead of the removed `sdk-trace-base`.

## 2.3.0

## 2.2.2

### Patch Changes

- e1408a1: Publish via npm trusted publishing (OIDC) with provenance; expand `repository` field in package manifests.

## 2.2.1

## 2.2.0

### Minor Changes

- 3ae3d26: Add `@idos-network/instrumentation`: OpenTelemetry instrumentation for the idOS SDK.

  Traces the public methods of `@idos-network/client`, `/consumer` and `/issuer`,
  with the `KwilActionClient.call` / `.execute` round-trips they trigger nested
  underneath as `db.*` spans. Every target is a class method, so patching works
  through `patchModuleExports` with no ESM loader hook; `--import` stays supported
  for automatic patching.

  `KwilActionClient` gains a `waitForTx` method: the tx-confirmation polling a
  synchronous `execute` already did, split out so it can be traced on its own.
  Behavior is unchanged.

  Arguments and return values are never recorded — they carry credentials and keys.
  Use `requestHook` / `responseHook` to opt in per deployment.
