---
"@idos-network/client": patch
---

Fix logout with the iframe enclave. `IframeEnclave.reset` throws, so logout never finished. Logout now calls the new `IframeEnclave.forgetParentOrigin`, which asks the enclave to forget the calling origin: it drops that origin's grant, so the next key use asks the user again, and leaves the stored profile that other sites share in place.
