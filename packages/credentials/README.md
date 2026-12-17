# idOS Credentials JavaScript SDK

`@idos-network/credentials` provides helpers for creating, verifying, parsing, and
classifying idOS verifiable credentials. It wraps the W3C Verifiable Credentials
data model with idOS-specific schemas for KYC, Face ID and EDD credential subjects.

Credentials are built and read through versioned classes. Each holds structured
`envelope` and `subject` data, validates it with `class-validator` decorators, and
can:

- `serializeSubject()` structured subject sections into the flat JSON-LD credential subject
- `deserialize()` a signed verifiable credential back into structured fields
- `issue()` a signed W3C verifiable credential from the current state

## Generated schemas

The classes in `src/schemas` are the source of truth for credential definitions.
The JSON-LD assets in `assets` are generated from them by reflecting over their
decorators.

Do not edit `assets/*.json` directly. Update the classes and run the generator,
which builds the package first because it reflects over `dist`:

```sh
pnpm --filter @idos-network/credentials generate:schemas
```

Generated contexts are loaded by URL in issued credentials. GitHub Pages publishes
every file in `assets` under `https://idos-network.github.io/idos-sdk-js/credentials/`,
and `https://ns.idos.network/credentials/<file>` serves the same file. KYC v4,
EDD v2, Selfie v1 and later versions name all their idOS contexts, envelopes included, under
the idOS URL, so the files can move to another host without changing any credential.
Older versions keep the GitHub Pages URLs they were issued with:

```text
KYC v4: https://ns.idos.network/credentials/idos-credentials-v2.json
        https://ns.idos.network/credentials/idos-credential-subject-v4.json
KYC v3: https://idos-network.github.io/idos-sdk-js/credentials/idos-credentials-v2.json
        https://idos-network.github.io/idos-sdk-js/credentials/idos-credential-subject-v3.json
```

Verifying with this package never fetches a context: the document loader in
`src/utils/loader.ts` maps each URL to its file in `assets`.

## Naming and versioning

Credential data is versioned because the idOS credential format evolves over
time. The package exports explicit versioned classes from
`@idos-network/credentials/schemas`:

| Class                          | Subject context                           |
| ------------------------------ | ----------------------------------------- |
| `VerifiableCredentialKycV1`    | `idos-credential-subject-v1.json`         |
| `VerifiableCredentialKycV2`    | `idos-credential-subject-v2.json`         |
| `VerifiableCredentialKycV3`    | `idos-credential-subject-v3.json`         |
| `VerifiableCredentialKycV4`    | `idos-credential-subject-v4.json`         |
| `VerifiableCredentialFaceIdV1` | `idos-credential-subject-face-id-v1.json` |
| `VerifiableCredentialEddV1`    | `idos-credential-subject-edd-v1.json`     |
| `VerifiableCredentialEddV2`    | `idos-credential-subject-edd-v2.json`     |
| `VerifiableCredentialSelfieV1` | `idos-credential-subject-selfie-v1.json`  |

Use explicit versioned classes when reading stored credentials with long-lived
compatibility requirements. Use the latest version when creating new credentials.

KYC v4 and EDD v2 carry the same fields as KYC v3 and EDD v1, plus KYC v4's
`person.taxIdSource` (`"MANUAL"` or `"DATABASE"`). Their subject
contexts give every field an explicit, stable IRI in the
`https://ns.idos.network/credentials#` namespace. Issue new credentials as KYC v4 or
EDD v2. `VerifiableCredentialKycV4` extends `VerifiableCredentialKycV3`, so
code written against v3 accepts it. Code that treats the versions differently must
check `VerifiableCredentialKycV4` first, since a v4 credential is also an instance of v3.
Selfie v1 uses the same per-field IRIs for its `biometric` fields as KYC v4.

The generator also writes `assets/idos-vocab.xml`, an RDF/XML (RDFS) document that
lists every term in that namespace with its datatype. It is published next to the
contexts as documentation; verifying a credential never loads it.

Published contexts are signed into issued credentials. Never change an existing
term's definition or a context directive; add a new context version instead.
`src/verifier/published-contexts.json` records every published context and
vocabulary term, and `published-contexts.test.ts` fails if a file differs from it.
The record is append-only: a new term in KYC v4, EDD v2 or Selfie v1 is added to it in
the same change, and a new context file gets its own entry. Contexts whose terms map to
datatypes (KYC v1–v3, EDD v1, the envelopes) are closed: don't add terms to them.

```typescript
import type { VerifiableCredential } from "@idos-network/credentials/types";

import { VerifiableCredentialKycV4 } from "@idos-network/credentials/schemas";
```

## Verifiable credentials

idOS credentials are W3C verifiable credentials with an idOS envelope and a
versioned credential subject.

```typescript
export interface VerifiableCredential<K> {
  "@context": string[];
  type: string[];
  issuer: string;
  id: string;
  level: string;
  kycLevel: number;
  issued: string;
  approvedAt: string;
  expirationDate?: string;
  credentialSubject: K;
  issuanceDate: string;
  proof: VerifiableCredentialProof;
}
```

The full credential is what gets encrypted and stored in idOS. Always verify the
credential proof before trusting or using its contents.

Working with credentials means using a versioned class rather than editing the
flat JSON-LD shape by hand:

| Field / method             | Role                                                       |
| -------------------------- | ---------------------------------------------------------- |
| `envelope`                 | Structured envelope fields (`id`, `level`, dates, …)       |
| `subject`                  | Structured subject: its own fields plus sections           |
| `setEnvelope(fields)`      | Set envelope fields                                        |
| `setSubject(fields)`       | Set the subject's own fields, such as `id`                 |
| `addSection(name, fields)` | Add one subject section (`person`, `idDocument`, …)        |
| `checkValidity()`          | Derive missing fields, then validate both halves           |
| `serializeSubject()`       | Flatten `subject` into the JSON-LD credential subject      |
| `serializeEnvelope()`      | The flat envelope fields                                   |
| `deserialize(vc)`          | Rebuild `envelope` and `subject` from an issued credential |
| `issue(issuer)`            | Sign a full verifiable credential                          |
| `level()` / `kycLevel()`   | Derive level values from structured subject data           |
| `publicNotes()`            | The notes stored unencrypted alongside the credential      |

`setEnvelope`, `setSubject` and `addSection` all return the credential, so calls
chain. Each rejects fields the target does not declare — a misspelled field would
otherwise vanish on serialization and produce a credential silently missing data.

Serialization converts `Date` values to ISO strings and `Buffer` files to base85;
deserialization reverses both. Sections are flattened with their name as a prefix
(`person.firstName` → `personFirstName`), while the subject's own fields travel
unprefixed.

## Create an issuer key

Credentials are signed with Ed25519 keys. You can pass either an
`Ed25519VerificationKey2020` instance or issuer key material that can be converted
to one.

```javascript
import { Ed25519VerificationKey2020 } from "@digitalbazaar/ed25519-verification-key-2020";

const issuer = "https://my-issuer.id";

const key = await Ed25519VerificationKey2020.generate({
  id: `${issuer}/keys/1`,
  controller: `${issuer}/issuers/1`,
});
```

For verification, the public key is enough:

```javascript
const trustedIssuer = {
  issuer: "https://my-issuer.id",
  publicKeyMultibase: key.publicKeyMultibase,
};
```

## Build a KYC credential

Each section is validated as it is added, and `issue()` builds and signs the full
verifiable credential. For KYC v3 and v4, `level` and `kycLevel` can be omitted from the
envelope: they are derived from the subject data during `serializeSubject()` /
`issue()`. `expirationDate` is derived only when `subject.idDocument.dateOfExpiry`
exists; otherwise it remains absent.

```typescript
import type { AvailableIssuerType, VerifiableCredential } from "@idos-network/credentials/types";

import { VerifiableCredentialKycV4 } from "@idos-network/credentials/schemas";

const id = "z6MkszZtxCmA2Ce4vUV132PCuLQmwnaDD5mw2L23fGNnsiX3";

const kycCredential = new VerifiableCredentialKycV4()
  .setEnvelope({
    id: `${issuer}/credentials/${id}`,
    issued: new Date("2022-01-01"),
    approvedAt: new Date("2022-01-01"),
    expirationDate: new Date("2030-01-01"),
  })
  .setSubject({ id: `uuid:${id}` })
  .addSection("person", {
    firstName: "John",
    familyName: "Doe",
    dateOfBirth: new Date("1990-01-01"),
    nationality: "US",
  })
  .addSection("idDocument", {
    type: "PASSPORT",
    country: "US",
    number: "123456789",
    frontFile: Buffer.from("ID document front"),
  })
  .addSection("contact", {
    email: "john@example.com",
  })
  .addSection("biometric", {
    selfieFile: Buffer.from("Selfie"),
    selfieFileType: "image/jpeg",
    source: "LIVENESS",
    provider: "FaceTec",
    selfieFileName: "selfie.jpg",
  });

// Optional: inspect the flat subject or derived level without issuing
const flatSubject = kycCredential.serializeSubject();
const level = kycCredential.level(); // "basic+liveness+email"

const issuerKey: AvailableIssuerType = key;

const credential: VerifiableCredential<unknown> = await kycCredential.issue(issuerKey);
```

Dates and files are accepted in either form: `new Date("2022-01-01")` or its ISO
string, a `Buffer` or its base85 encoding.

## Build a Face ID credential

```typescript
import { VerifiableCredentialFaceIdV1 } from "@idos-network/credentials/schemas";

const faceIdCredential = new VerifiableCredentialFaceIdV1()
  .setEnvelope({
    id: `${issuer}/credentials/${id}`,
    approvedAt: new Date("2022-01-01"),
  })
  .setSubject({
    faceSignUserId: "11111111-1111-1111-1111-111111111111",
  });

const issuedFaceIdCredential = await faceIdCredential.issue(key);
// issuedFaceIdCredential.level === "human", derived rather than set
```

## Build a selfie credential

`VerifiableCredentialSelfieV1` holds a selfie and nothing else, for example one retaken
in a step-up check. It is not an identity credential: it has no person, no ID document
and no other section, and it makes no identity claim. Its `biometric` section has the
same fields as KYC v3's.

Its public notes have `type: "selfie"` and a `liveness` claim, never `identity`. Its level
is `unverified`, or `unverified+liveness` when `source` is `"LIVENESS"`, so a request
for `basic` or `plus` never matches it. It has no `kycLevel`, and `checkValidity()`
rejects one set on the envelope.

```typescript
import { VerifiableCredentialSelfieV1 } from "@idos-network/credentials/schemas";

const selfieCredential = new VerifiableCredentialSelfieV1()
  .setEnvelope({ id: `${issuer}/credentials/${id}`, issued: new Date("2022-01-01") })
  .setSubject({ id: `uuid:${id}` })
  .addSection("biometric", {
    selfieFile: Buffer.from("Selfie"),
    selfieFileType: "image/jpeg",
    source: "LIVENESS",
    provider: "FaceTec",
    selfieFileName: "selfie.jpg",
  });

selfieCredential.publicNotes();
// { type: "selfie", level: "unverified+liveness", claims: { liveness: "LIVENESS" } }

const issuedSelfieCredential = await selfieCredential.issue(key);
```

## Serialize and deserialize

Use `serializeSubject()` when you need the flat credential subject. Use
`deserialize()` when you already have a verifiable credential and want structured
access to its fields.

```typescript
import { VerifiableCredentialKycV4 } from "@idos-network/credentials/schemas";

const flatSubject = kycCredential.serializeSubject();
// Dates -> ISO strings, Buffers -> base85, sections -> prefixed keys
// e.g. person.firstName -> personFirstName

const roundTrip = new VerifiableCredentialKycV4();
await roundTrip.deserialize(credential);

console.log(roundTrip.envelope.id);
console.log(roundTrip.subject.person?.firstName);
console.log(roundTrip.subject.idDocument?.frontFile); // Buffer
```

`deserialize()` rejects a credential whose subject carries a field the version does
not declare: the subject context defines the subject exhaustively, so an unknown
key means the credential does not match the `@context` it claims. The envelope is
the lenient half — the credential's own W3C fields (`proof`, `issuanceDate`,
`type`, `issuer`) are dropped rather than rejected.

## Verify a credential

`verifyCredential` checks a credential against a list of trusted issuers. It
returns as soon as one issuer verifies the credential successfully. A credential
whose `@context` is not made only of absolute URLs is reported as not verified:
the proof covers the RDF graph, and an embedded context could map the JSON fields
onto that graph differently.

A verified credential is not yet safe to read. Always read it through
`parseCredential()` (next section), which checks the subject context and the
fields, never from the raw JSON.

Only KYC v4, EDD v2 and Selfie v1 bind every value to its field name. In KYC v1–v3 and EDD v1,
fields of the same datatype share one predicate, so the proof covers their values
but not which field holds which value. Before a decision that depends on a
specific field of such a credential (a country, a screening result), trust it only
when the issuer wrote the copy you read: the shared credential's `inserter_type` is
`dwg` or `mm_operator`, not `user`. Otherwise require a KYC v4 or EDD v2 credential.

```javascript
import { verifyCredential } from "@idos-network/credentials/verifier";

const allowedIssuers = [
  {
    issuer: "https://my-issuer.id",
    publicKeyMultibase: key.publicKeyMultibase,
  },
  key,
];

const [verified, resultsByIssuer] = await verifyCredential(credential, allowedIssuers);

console.log("Verified:", verified);
console.log("Results by issuer:", resultsByIssuer);
```

## Parse a credential

`parseCredential` inspects the credential subject `@context`, constructs the
matching version, then deserializes and validates it. An unknown context throws so
callers can handle unsupported versions explicitly.

Parsing does **not** verify the signature — the result reflects whatever was in the
input, signed or forged. For untrusted input call `verifyCredential()` first, and
only parse once it reports verified. Use both: verifying alone doesn't check which
context the JSON fields were read with, and parsing alone doesn't check the proof.

```typescript
import { parseCredential } from "@idos-network/credentials/parser";
import { VerifiableCredentialKycV3 } from "@idos-network/credentials/schemas";
import { verifyCredential } from "@idos-network/credentials/verifier";

const [verified] = await verifyCredential(credential, allowedIssuers);
if (!verified) throw new Error("Credential is not verified");

const parsed = await parseCredential(credential);

if (parsed instanceof VerifiableCredentialKycV3) {
  // KYC v3 and v4: v4 extends v3
  console.log(parsed.subject.person?.firstName);
  console.log(parsed.level());
}
```

## Derive a level

For KYC v3 and v4, call `level()` to derive the string level from structured subject data:
a verified address proof yields `plus`, and optional addons include `liveness`,
`email`, `phoneNumber`, `edd`, `sow`, `screening`, and `onboarding`. An email or
phone number with `emailSource` / `phoneNumberSource` set to `"MANUAL"` (typed in,
not verified) is kept in the credential but does not add its addon. The same goes
for a `sourceOfWealth` whose required `source` is `"MANUAL"` (self-attested): it adds
no `sow` and does not count towards `kycLevel` 3. An `edd` whose required
`sourceOfFundsSource` (required with a `sourceOfFundsProofFile`) is `"MANUAL"` adds no `edd`. Only a `biometric` whose required
`source` is `"LIVENESS"` adds `liveness` and reaches `kycLevel` 1; a plain `"SELFIE"` does
not. `kycLevel()` derives the numeric level (0–3) from the same data.

The level leaves out the `"MANUAL"` data above. The one exception is `onboarding`: the
questionnaire is always filled in by the person, yet it still adds its addon.
`publicNotes()` also carries `claims`, which list self-attested data too; see
[Match claims](#match-claims).

```javascript
import { VerifiableCredentialKycV4 } from "@idos-network/credentials/schemas";

const kycCredential = new VerifiableCredentialKycV4()
  .setSubject({ id: "uuid:1234" })
  .addSection("person", {
    firstName: "John",
    familyName: "Doe",
    dateOfBirth: new Date("1990-01-01"),
    nationality: "US",
  })
  .addSection("idDocument", {
    type: "PASSPORT",
    country: "US",
    number: "123456789",
    frontFile: Buffer.from("ID document front"),
  })
  .addSection("contact", {
    email: "john@example.com",
  })
  .addSection("biometric", {
    selfieFile: Buffer.from("Selfie"),
    selfieFileType: "image/jpeg",
    source: "LIVENESS",
    provider: "FaceTec",
    selfieFileName: "selfie.jpg",
  });

const level = kycCredential.level();
// level = "basic+liveness+email"

const kycLevel = kycCredential.kycLevel();
// kycLevel = 1
```

## Match claims

KYC v3 public notes carry `claims`: what the credential claims and how each claim was
obtained. The keys are `identity`, `address` and the level addons (`liveness`, `email`,
`phoneNumber`, `edd`, `sow`, `screening`, `onboarding`). The values are the sources:
`residentialAddress.source` for `address`, `"MANUAL"` or `"VERIFIED"` for `email`,
`phoneNumber`, `edd` and `sow`, `screening.source` (`"DB"`) for `screening`, `"MANUAL"` for
`onboarding` (a questionnaire the person fills in), `biometric.source` (`"LIVENESS"` or
`"SELFIE"`, a plain photo) for `liveness`, and `"VERIFIED"` for `identity`.
Unlike the level, claims include self-attested (`"MANUAL"`) data.
A selfie credential's public notes carry only `liveness`, so a requirement of
`liveness` alone matches it too; require `identity` as well, or `type: "kyc"` through
`publicNotesConstraint`, when you need a KYC credential.

`matchClaims` checks that every required claim is present with one of its accepted
sources. Credentials issued before `claims` existed only have a level, so their claims
are derived from it: each part of the level counts as `"VERIFIED"` (`liveness` as
`"LIVENESS"`, `screening` as `"DB"`, `onboarding` as `"MANUAL"`), and `plus` as an address
from `"PROOF_OF_ADDRESS"`.

```javascript
import { highestMatchingCredential, matchClaims } from "@idos-network/credentials/utils";

const publicNotes = kycCredential.publicNotes();
// { type: "kyc", level: "basic", kycLevel: 0,
//   claims: { identity: "VERIFIED", email: "MANUAL" } }

matchClaims({ identity: ["VERIFIED"], email: ["VERIFIED", "MANUAL"] }, publicNotes);
// true: a self-attested email is accepted

matchClaims({ email: ["VERIFIED"] }, publicNotes);
// false

const pickedCredential = highestMatchingCredential([...idOSCredentials], "unverified", {
  claims: { liveness: ["LIVENESS"], address: ["PROOF_OF_ADDRESS", "MANUAL"] },
});
// The highest-scoring credential with verified liveness and an address from a proof or typed in.

await loggedInClient.filterCredentials({
  acceptedIssuers,
  claimsFilter: { liveness: ["LIVENESS"], email: ["VERIFIED", "MANUAL"] },
});
```

## Match levels and credentials (deprecated)

`matchLevelOrHigher`, `pickHighestMatchingLevel` and the `addons` option of
`highestMatchingCredential` are deprecated: the level leaves out self-attested data. Use
[`matchClaims`](#match-claims) and the `claims` option instead. They keep working, and
issuers still write the level into public notes for consumers on older versions.

```javascript
import {
  highestMatchingCredential,
  matchLevelOrHigher,
  pickHighestMatchingLevel,
} from "@idos-network/credentials/utils";

const hasBasicLiveness = matchLevelOrHigher("basic", ["liveness"], "basic+liveness");
// hasBasicLiveness = true

const hasBasicLivenessAndEmail = matchLevelOrHigher(
  "basic",
  ["liveness", "email"],
  "basic+liveness",
);
// hasBasicLivenessAndEmail = false

const hasBasicLivenessFromPlus = matchLevelOrHigher("basic", ["liveness"], "plus+liveness");
// hasBasicLivenessFromPlus = true

const pickedLevel = pickHighestMatchingLevel(
  ["basic+liveness", "plus+liveness+email", "plus+liveness+email+phoneNumber"],
  "plus",
  ["liveness", "email"],
);
// pickedLevel = "plus+liveness+email+phoneNumber"

const pickedCredential = highestMatchingCredential([...idOSCredentials], "basic", {
  addons: ["email", "liveness"],
  publicNotesConstraint: {
    status: "approved",
    type: "kyc",
  },
});
// pickedCredential is the highest-scoring credential that matches the level,
// addons, and public notes constraints.
```
