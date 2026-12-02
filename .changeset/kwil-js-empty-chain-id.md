---
"@idos-network/kwil-js": patch
---

Building a transaction with an empty `chainId` now throws `chainId is required to build a transaction.` before any network call or signature. A transaction signed with an empty chain ID is bound to no network and could be replayed on any chain; idOS nodes reject it.
