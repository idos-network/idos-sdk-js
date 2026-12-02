---
"@idos-network/client": patch
---

Fix logout with the iframe enclave. `IframeEnclave.reset` throws, so logout never finished. Logout now calls the new `IframeEnclave.forgetParentOrigin`, which asks the enclave to forget the calling origin: it drops the cached key and that origin's grant, and leaves storage that other sites share in place. If the enclave does not answer within 10 seconds, logout rejects and can be retried.
