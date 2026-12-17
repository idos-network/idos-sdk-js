---
"@idos-network/enclave": minor
"idos-enclave": patch
---

MPC client: add a `retiredNodes` option listing engines that no longer serve the contract. They keep their places in the contract's node list, but the client sends them nothing: their shares are not uploaded, and secrets are rebuilt from the other engines. Each request to an engine now times out after 20 seconds, so an engine that stops answering counts as a missing share instead of holding the whole unlock.

`downloadSecret` also returns `verified`: whether enough shares came back for an altered one to make reconstruction fail. The enclave accepts an unverified password only when an expected public key is set, so the key it derives is checked.

The idOS enclave retires one engine per operator on production and playground and rebuilds a password from any 3 shares, so one of the 4 active engines can be down.
