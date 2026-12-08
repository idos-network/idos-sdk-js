import { describe, expect, it } from "vitest";

import {
  claimsFromPublicNotes,
  highestMatchingCredential,
  matchClaims,
  matchLevelOrHigher,
} from "../../utils";
import { IDOS_PUBLIC_URL } from "../../utils/loader";
import { KycV3 } from "../KycV3";
import { CredentialValidationError } from "../utils";
import { SelfieV1 } from "./index";

const CRED_ID = "https://issuer.example/credentials/123";

const biometric = {
  source: "LIVENESS",
  provider: "FaceTec",
  selfieFile: Buffer.from("Selfie"),
  selfieFileType: "image/jpeg",
  selfieFileName: "selfie.jpg",
} as const;

function selfie(source: "LIVENESS" | "SELFIE" = "LIVENESS") {
  return new SelfieV1()
    .setEnvelope({ id: CRED_ID, issued: new Date("2026-12-01") })
    .setSubject({ id: "uuid:abc" })
    .addSection("biometric", { ...biometric, source });
}

describe("SelfieV1", () => {
  it("serializes the biometric section under its own context", () => {
    const credential = selfie();

    expect(credential.serializeSubject()).toEqual({
      "@context": [`${IDOS_PUBLIC_URL}idos-credential-subject-selfie-v1.json`],
      id: "uuid:abc",
      biometricSource: "LIVENESS",
      biometricProvider: "FaceTec",
      biometricSelfieFile: "<~;e9cWBk7~>",
      biometricSelfieFileType: "image/jpeg",
      biometricSelfieFileName: "selfie.jpg",
    });
    expect(credential.serializeEnvelope().level).toBe("unverified+liveness");
    expect(credential.serializeEnvelope().kycLevel).toBeUndefined();
  });

  it("publishes its type, level and liveness claim, and no identity claim", () => {
    expect(selfie().publicNotes()).toEqual({
      type: "selfie",
      level: "unverified+liveness",
      claims: { liveness: "LIVENESS" },
    });
    expect(selfie("SELFIE").publicNotes()).toEqual({
      type: "selfie",
      level: "unverified",
      claims: { liveness: "SELFIE" },
    });
  });

  it("reports liveness the way a KYC credential with the same section does", () => {
    const kyc = new KycV3().addSection("biometric", biometric);

    expect(selfie().claims().liveness).toBe(kyc.claims().liveness);
  });

  it("never matches a request for an identity or a KYC level", () => {
    const notes = selfie().publicNotes() as { level: string; claims: Record<string, string> };

    expect(claimsFromPublicNotes(notes)).toEqual({ liveness: "LIVENESS" });
    expect(matchClaims({ liveness: ["LIVENESS"] }, notes)).toBe(true);
    expect(matchClaims({ identity: ["VERIFIED"] }, notes)).toBe(false);
    // Without its claims, the claims derived from the level carry no identity either.
    expect(matchClaims({ identity: ["VERIFIED"] }, { level: notes.level })).toBe(false);

    for (const level of ["basic", "plus"] as const) {
      expect(matchLevelOrHigher(level, [], notes.level)).toBe(false);
      expect(matchLevelOrHigher(level, ["liveness"], notes.level)).toBe(false);
      expect(
        highestMatchingCredential([{ public_notes: JSON.stringify(notes) }], level, {}),
      ).toBeUndefined();
    }
  });

  it("requires the biometric section", () => {
    const credential = new SelfieV1().setEnvelope({ id: CRED_ID }).setSubject({ id: "uuid:abc" });

    expect(() => credential.checkValidity()).toThrow(CredentialValidationError);
    expect(() => credential.checkValidity()).toThrow(/biometric/);
  });

  it("refuses an invalid biometric field", () => {
    expect(() =>
      new SelfieV1().addSection("biometric", {
        ...biometric,
        source: "VIDEO" as "LIVENESS",
      }),
    ).toThrow(/source/);

    const credential = selfie();
    credential.addSection("biometric", { ...biometric, selfieFileType: "not a mime type" }, false);
    expect(() => credential.checkValidity()).toThrow(/selfieFileType/);
  });

  it("has no person, ID document or other section", () => {
    // @ts-expect-error - a selfie credential has no person section
    expect(() => new SelfieV1().addSection("person", { firstName: "John" })).toThrow(
      "Unknown section: person",
    );
  });

  it("refuses a KYC level", () => {
    const credential = selfie().setEnvelope({ kycLevel: 1 });

    expect(() => credential.checkValidity()).toThrow("A selfie credential has no kycLevel");
  });
});
