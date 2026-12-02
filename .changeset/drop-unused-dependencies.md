---
"@idos-network/credentials": patch
"@idos-network/enclave": patch
"@idos-network/issuer": patch
"@idos-network/utils": patch
---

Drop dependencies the packages never import: `zod` from credentials and enclave, `@idos-network/kwil-js` from issuer, `tiny-invariant` from utils.
