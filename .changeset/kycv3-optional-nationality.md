---
"@idos-network/credentials": patch
---

`person.nationality` is now optional in KYC v3 and v4, so a credential can be issued from a document that leaves the nationality unspecified (ICAO `XXX`). Leave the field out in that case: a value that is present must still be an ISO 3166-1 alpha-2 code, and `XXX` is rejected. Code that reads these credentials can no longer assume a nationality is set, even when the person is not stateless and has no second nationality.
