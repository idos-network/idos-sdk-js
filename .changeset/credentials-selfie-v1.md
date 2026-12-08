---
"@idos-network/credentials": minor
---

Add `VerifiableCredentialSelfieV1`, a credential for a selfie alone: a `biometric` section with KYC v4's per-field IRIs, under its own subject context at `https://ns.idos.network/credentials/idos-credential-subject-selfie-v1.json`. It is not an identity credential: its public notes have `type: "selfie"` and a `liveness` claim but no `identity` claim, and its level (`unverified` or `unverified+liveness`) never matches a `basic` or `plus` request.
