---
"@idos-network/client": patch
---

Login and logout with the iframe enclave no longer wait forever on an iframe that is gone or hung. `IframeEnclave.reconfigure` and `IframeEnclave.forgetParentOrigin` reject if the enclave does not answer within 10 seconds. Before, a hung login also blocked every later logout. A logout that times out can be retried. Requests that wait for the user, such as unlock and confirm, still have no timeout.
