import { type JsonLDDocumentLoaderInstance, JsonLdDocumentLoader } from "jsonld-document-loader";

import ed25519Signature2020V1 from "../../assets/ed25519-signature-2020-v1.json";
import idosCredentialSubjectEddV1 from "../../assets/idos-credential-subject-edd-v1.json";
import idosCredentialSubjectEddV2 from "../../assets/idos-credential-subject-edd-v2.json";
// Maybe we can generate those imports alongside the JSON-LD
import idosCredentialSubjectFaceIdV1 from "../../assets/idos-credential-subject-face-id-v1.json";
import idosCredentialSubjectSelfieV1 from "../../assets/idos-credential-subject-selfie-v1.json";
import idosCredentialSubjectV1 from "../../assets/idos-credential-subject-v1.json";
import idosCredentialSubjectV2 from "../../assets/idos-credential-subject-v2.json";
import idosCredentialSubjectV3 from "../../assets/idos-credential-subject-v3.json";
import idosCredentialSubjectV4 from "../../assets/idos-credential-subject-v4.json";
import idosCredentialsV1 from "../../assets/idos-credentials-v1.json";
import idosCredentialsV2 from "../../assets/idos-credentials-v2.json";
import v1 from "../../assets/v1.json";

export const CONTEXT_V1 = "https://www.w3.org/2018/credentials/v1";
export const CONTEXT_ED25519_SIGNATURE_2020_V1 = "https://w3id.org/security/suites/ed25519-2020/v1";

/**
 * Where `.github/workflows/static.yml` publishes every file in `assets/`, on GitHub Pages.
 * Credentials of KYC v1–v3, EDD v1 and FaceId v1 name their contexts under this URL, so it must
 * keep serving them.
 */
export const BASE_PUBLIC_URL = "https://idos-network.github.io/idos-sdk-js/credentials/";

/**
 * The idOS-owned URL for the same files, named by KYC v4, EDD v2, Selfie v1 and later versions. It serves
 * `<IDOS_PUBLIC_URL><file>` as `<BASE_PUBLIC_URL><file>` (today a redirect, set up in the infra
 * repository), so the files can move to another host without changing any credential.
 */
export const IDOS_PUBLIC_URL = "https://ns.idos.network/credentials/";

export const CONTEXT_IDOS_CREDENTIAL_V1: string = `${BASE_PUBLIC_URL}idos-credentials-v1.json`;
export const CONTEXT_IDOS_CREDENTIAL_V2: string = `${BASE_PUBLIC_URL}idos-credentials-v2.json`;
export const CONTEXT_IDOS_CREDENTIAL_V1_SUBJECT: string = `${BASE_PUBLIC_URL}idos-credential-subject-v1.json`;
export const CONTEXT_IDOS_CREDENTIAL_V2_SUBJECT: string = `${BASE_PUBLIC_URL}idos-credential-subject-v2.json`;
export const CONTEXT_IDOS_CREDENTIAL_V3_SUBJECT: string = `${BASE_PUBLIC_URL}idos-credential-subject-v3.json`;
export const CONTEXT_IDOS_CREDENTIAL_V1_FACE_ID: string = `${BASE_PUBLIC_URL}idos-credential-subject-face-id-v1.json`;
export const CONTEXT_IDOS_CREDENTIAL_V1_EDD: string = `${BASE_PUBLIC_URL}idos-credential-subject-edd-v1.json`;

// KYC v4, EDD v2 and Selfie v1 name every context of theirs, the envelopes included, under IDOS_PUBLIC_URL.
export const CONTEXT_IDOS_CREDENTIAL_V1_IDOS_HOST: string = `${IDOS_PUBLIC_URL}idos-credentials-v1.json`;
export const CONTEXT_IDOS_CREDENTIAL_V2_IDOS_HOST: string = `${IDOS_PUBLIC_URL}idos-credentials-v2.json`;
export const CONTEXT_IDOS_CREDENTIAL_V4_SUBJECT: string = `${IDOS_PUBLIC_URL}idos-credential-subject-v4.json`;
export const CONTEXT_IDOS_CREDENTIAL_V2_EDD: string = `${IDOS_PUBLIC_URL}idos-credential-subject-edd-v2.json`;
export const CONTEXT_IDOS_CREDENTIAL_V1_SELFIE: string = `${IDOS_PUBLIC_URL}idos-credential-subject-selfie-v1.json`;

export function buildDocumentLoader(): JsonLDDocumentLoaderInstance {
  const loader = new JsonLdDocumentLoader();

  loader.addStatic(CONTEXT_V1, v1);
  loader.addStatic(CONTEXT_ED25519_SIGNATURE_2020_V1, ed25519Signature2020V1);

  // Envelopes
  loader.addStatic(CONTEXT_IDOS_CREDENTIAL_V1, idosCredentialsV1);
  loader.addStatic(CONTEXT_IDOS_CREDENTIAL_V2, idosCredentialsV2);
  loader.addStatic(CONTEXT_IDOS_CREDENTIAL_V1_IDOS_HOST, idosCredentialsV1);
  loader.addStatic(CONTEXT_IDOS_CREDENTIAL_V2_IDOS_HOST, idosCredentialsV2);

  // KYC
  loader.addStatic(CONTEXT_IDOS_CREDENTIAL_V1_SUBJECT, idosCredentialSubjectV1);
  loader.addStatic(CONTEXT_IDOS_CREDENTIAL_V2_SUBJECT, idosCredentialSubjectV2);
  loader.addStatic(CONTEXT_IDOS_CREDENTIAL_V3_SUBJECT, idosCredentialSubjectV3);
  loader.addStatic(CONTEXT_IDOS_CREDENTIAL_V4_SUBJECT, idosCredentialSubjectV4);

  // PoP
  loader.addStatic(CONTEXT_IDOS_CREDENTIAL_V1_FACE_ID, idosCredentialSubjectFaceIdV1);

  // EDD
  loader.addStatic(CONTEXT_IDOS_CREDENTIAL_V1_EDD, idosCredentialSubjectEddV1);
  loader.addStatic(CONTEXT_IDOS_CREDENTIAL_V2_EDD, idosCredentialSubjectEddV2);

  // Selfie
  loader.addStatic(CONTEXT_IDOS_CREDENTIAL_V1_SELFIE, idosCredentialSubjectSelfieV1);

  // DEPRECATED: Those should be removed
  [
    "1356fea6672d22deb07fedc5fa427478b2e1654c",
    "346f14468348e4f3dd00039c89ce9bb49d88777c",
    "1e8421744e037dfd7b0289cb39261c73ab6d643c",
    "0049d2e93f8913c42398372e2bb65d92bed38ac0",
  ].forEach((hash) => {
    loader.addStatic(
      `https://raw.githubusercontent.com/idos-network/idos-sdk-js/${hash}/packages/%40credentials/assets/idos-credentials-v1.json`,
      idosCredentialsV1,
    );
    loader.addStatic(
      `https://raw.githubusercontent.com/idos-network/idos-sdk-js/${hash}/packages/%40credentials/assets/idos-credential-subject-v1.json`,
      idosCredentialSubjectV1,
    );
  });

  // DEPRECATED: Those should be removed
  ["1bc3503f5302a7e42777076445d5b05fec8db429"].forEach((hash) => {
    loader.addStatic(
      `https://raw.githubusercontent.com/idos-network/idos-sdk-js/${hash}/packages/issuer-sdk-js/assets/idos-credentials-v1.json`,
      idosCredentialsV1,
    );
    loader.addStatic(
      `https://raw.githubusercontent.com/idos-network/idos-sdk-js/${hash}/packages/issuer-sdk-js/assets/idos-credential-subject-v1.json`,
      idosCredentialSubjectV1,
    );
  });

  return loader.build();
}

export const defaultDocumentLoader: JsonLDDocumentLoaderInstance = buildDocumentLoader();
