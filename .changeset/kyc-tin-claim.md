---
"@idos-network/credentials": minor
---

Add a `tin` claim to KYC v3 and v4 public notes, set when the person has both `taxIdNumber` and `taxIdIssuingCountry`. KYC v4 adds an optional `person.taxIdSource` (`MANUAL` or `DATABASE`) as the claim's source; KYC v3 always claims it as `MANUAL`.
