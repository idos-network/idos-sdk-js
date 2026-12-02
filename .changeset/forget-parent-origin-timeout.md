---
"@idos-network/client": patch
---

Logout with the iframe enclave no longer waits forever on an iframe that is gone or hung. `IframeEnclave.forgetParentOrigin` rejects if the enclave does not answer within 10 seconds, so logout fails and can be retried.
