import { fileToBase85 } from "@idos-network/utils/codecs";
import { describe, expect, it } from "vitest";

import type { VerifiableCredential } from "../../types";

import { KycV3 } from ".";
import { matchClaims } from "../../utils";
import { registerTransliteration } from "../../utils/transliterate";
import { KycV4 } from "../KycV4";

/** A credential with the required sections filled in, ready to be extended per test. */
function basicCredential(): KycV3 {
  const credential = new KycV3();

  credential.setEnvelope({
    id: "https://issuer.example/credentials/123",
    issued: new Date("2022-01-01"),
    approvedAt: new Date("2022-01-02"),
    expirationDate: new Date("2030-01-01"),
  });

  credential.setSubject({ id: "uuid:abc" });
  credential.addSection("person", {
    firstName: "John",
    familyName: "Doe",
    nationality: "US",
    dateOfBirth: new Date("1990-01-01"),
  });
  credential.addSection("idDocument", {
    type: "PASSPORT",
    number: "123456789",
    country: "US",
    frontFile: Buffer.from("Front"),
    frontFileType: "image/jpeg",
    frontFileName: "front.jpg",
  });

  return credential;
}

/** Wraps a flat subject into a credential of the shape `deserialize` accepts. */
function serializedCredential(
  credentialSubject: Record<string, unknown>,
): VerifiableCredential<unknown> {
  return {
    "@context": [],
    type: ["VerifiableCredential"],
    issuer: "did:example:issuer",
    id: "https://issuer.example/credentials/123",
    level: "basic+liveness",
    kycLevel: 1,
    issued: new Date("2022-01-01").toISOString(),
    approvedAt: new Date("2022-01-02").toISOString(),
    expirationDate: new Date("2030-01-01").toISOString(),
    issuanceDate: new Date("2022-01-01").toISOString(),
    credentialSubject,
    proof: {
      type: "Ed25519Signature2020",
      created: new Date("2022-01-01").toISOString(),
      verificationMethod: "did:example:issuer#key-1",
      proofValue: "proof",
      proofPurpose: "assertionMethod",
    },
  } as unknown as VerifiableCredential<unknown>;
}

describe("KycV3 validity", () => {
  it("is valid with required fields", () => {
    const credential = basicCredential();
    credential.addSection("biometric", {
      selfieFile: Buffer.from("Selfie"),
      selfieFileType: "image/jpeg",
      source: "LIVENESS",
      provider: "FaceTec",
      selfieFileName: "selfie.jpg",
      selfieMatch: 99,
    });

    expect(() => credential.checkValidity()).not.toThrow();
    expect(credential.level()).toBe("basic+liveness");
  });

  it("can issue a level = 0 credentials", async () => {
    const credential = new KycV3();
    credential.setEnvelope({ id: "https://issuer.example/credentials/123" });
    credential.setSubject({ id: "uuid:abc" });
    credential.addSection("person", {
      firstName: "John",
      dateOfBirth: new Date("1990-01-01"),
      nationality: "US",
    });
    credential.addSection("residentialAddress", {
      source: "MANUAL",
      street: "Main St",
      city: "New York",
      country: "US",
    });
    credential.addSection("contact", { phoneNumber: "+1234567890" });

    expect(() => credential.checkValidity()).not.toThrow();
    expect(credential.kycLevel()).toBe(0);
    expect(credential.level()).toBe("unverified+phoneNumber");
  });

  it("leaves a MANUAL email out of the level but keeps a VERIFIED phone number", () => {
    const credential = basicCredential();
    credential.addSection("contact", {
      email: "john@example.com",
      emailSource: "MANUAL",
      phoneNumber: "+1234567890",
      phoneNumberSource: "VERIFIED",
    });

    expect(() => credential.checkValidity()).not.toThrow();
    expect(credential.level()).toBe("basic+phoneNumber");
    expect(credential.serializeSubject()).toMatchObject({ contactEmailSource: "MANUAL" });
    expect(credential.claims()).toEqual({
      identity: "VERIFIED",
      email: "MANUAL",
      phoneNumber: "VERIFIED",
    });
  });

  it("claims a TIN only with its issuing country, as self-attested in v3", () => {
    const person = {
      firstName: "John",
      nationality: "US",
      dateOfBirth: new Date("1990-01-01"),
      taxIdNumber: "123-45-6789",
    };

    expect(new KycV3().addSection("person", person).claims()).toEqual({});
    expect(
      new KycV3().addSection("person", { ...person, taxIdIssuingCountry: "US" }).claims(),
    ).toEqual({ tin: "MANUAL" });
    expect(() =>
      new KycV3().addSection("person", { ...person, taxIdSource: "DATABASE" } as never),
    ).toThrow(/Unexpected person fields: taxIdSource/);
  });

  it("claims a TIN with its source in v4, and round-trips the source", async () => {
    const person = {
      firstName: "John",
      nationality: "US",
      dateOfBirth: new Date("1990-01-01"),
      taxIdNumber: "123-45-6789",
      taxIdIssuingCountry: "US",
    };

    expect(new KycV4().addSection("person", person).claims()).toEqual({ tin: "MANUAL" });
    expect(() =>
      new KycV4().addSection("person", { ...person, taxIdSource: "GPS" as never }),
    ).toThrow();

    const credential = new KycV4()
      .setEnvelope({
        id: "https://issuer.example/credentials/123",
        issued: new Date("2022-01-01"),
        approvedAt: new Date("2022-01-02"),
      })
      .setSubject({ id: "uuid:abc" })
      .addSection("person", { ...person, taxIdSource: "DATABASE" });
    expect(credential.claims()).toEqual({ tin: "DATABASE" });

    const serialized = credential.serializeSubject();
    expect(serialized).toMatchObject({ personTaxIdSource: "DATABASE" });

    const roundTrip = new KycV4();
    await roundTrip.deserialize(serializedCredential(serialized));
    expect(roundTrip.subject.person?.taxIdSource).toBe("DATABASE");
    expect(roundTrip.claims()).toEqual({ tin: "DATABASE" });
  });

  it("leaves a SELFIE without a liveness check out of the level", () => {
    const credential = basicCredential();
    credential.addSection("biometric", {
      source: "SELFIE",
      provider: "FaceTec",
      selfieFile: Buffer.from("Selfie"),
      selfieFileType: "image/jpeg",
      selfieFileName: "selfie.jpg",
    });

    expect(credential.level()).toBe("basic");
    expect(credential.kycLevel()).toBe(0);
    expect(credential.claims()).toEqual({ identity: "VERIFIED", liveness: "SELFIE" });
  });

  it("requires the source and provider of a biometric", () => {
    expect(() =>
      new KycV3().addSection("biometric", {
        selfieFile: Buffer.from("Selfie"),
        selfieFileType: "image/jpeg",
        selfieFileName: "selfie.jpg",
      } as never),
    ).toThrow(/source.*provider|provider.*source/);
    expect(() =>
      new KycV3().addSection("biometric", {
        source: "LIVENESS",
        provider: "",
        selfieFile: Buffer.from("Selfie"),
        selfieFileType: "image/jpeg",
        selfieFileName: "selfie.jpg",
      }),
    ).toThrow(/provider/);
  });

  it("leaves a MANUAL phone number out of the level", () => {
    const credential = basicCredential();
    credential.addSection("contact", { phoneNumber: "+1234567890", phoneNumberSource: "MANUAL" });

    expect(credential.level()).toBe("basic");
    expect(credential.claims()).toEqual({ identity: "VERIFIED", phoneNumber: "MANUAL" });
  });

  it("rejects a null contact source, which would otherwise count as verified", () => {
    expect(() =>
      new KycV3().addSection("contact", { email: "john@example.com", emailSource: null as never }),
    ).toThrow(/emailSource/);
    expect(() =>
      new KycV3().addSection("contact", {
        phoneNumber: "+1234567890",
        phoneNumberSource: null as never,
      }),
    ).toThrow(/phoneNumberSource/);
    expect(() => new KycV3().addSection("contact", { email: "john@example.com" })).not.toThrow();
  });

  it("rejects a subject missing a required section", () => {
    const credential = new KycV3();
    credential.setEnvelope({ id: "https://issuer.example/credentials/123" });
    credential.setSubject({ id: "uuid:abc" });

    expect(() => credential.checkValidity()).toThrow(/person/);
  });

  it("requires one of firstName or familyName", () => {
    expect(() =>
      new KycV3().addSection("person", { nationality: "US", dateOfBirth: new Date("1990-01-01") }),
    ).toThrow(/firstName/);

    expect(() =>
      new KycV3().addSection("person", {
        familyName: "Doe",
        nationality: "US",
        dateOfBirth: new Date("1990-01-01"),
      }),
    ).not.toThrow();
  });

  it("requires a nationality unless stateless or holding a second one", () => {
    expect(() =>
      new KycV3().addSection("person", { firstName: "John", dateOfBirth: new Date("1990-01-01") }),
    ).toThrow(/nationality/);

    expect(() =>
      new KycV3().addSection("person", {
        firstName: "John",
        stateless: true,
        dateOfBirth: new Date("1990-01-01"),
      }),
    ).not.toThrow();

    expect(() =>
      new KycV3().addSection("person", {
        firstName: "John",
        secondNationality: "GB",
        dateOfBirth: new Date("1990-01-01"),
      }),
    ).not.toThrow();
  });

  it("requires proof fields on a verified address, but still checks their types when unverified", () => {
    expect(() =>
      new KycV3().addSection("residentialAddress", {
        source: "PROOF_OF_ADDRESS",
        street: "Main St",
        city: "New York",
        country: "US",
      }),
    ).toThrow(/proofCategory|proofFile/);

    expect(() =>
      new KycV3().addSection("residentialAddress", {
        source: "MANUAL",
        street: "Oak Ave",
        city: "Boston",
        country: "US",
      }),
    ).not.toThrow();

    expect(() =>
      new KycV3().addSection("residentialAddress", {
        source: "MANUAL",
        street: "Oak Ave",
        city: "Boston",
        country: "US",
        proofFile: "not-a-buffer" as never,
        proofFileType: "image/jpeg",
        proofFileName: "proof.jpg",
      }),
    ).toThrow(/proofFile/);
  });

  it("accepts an external-database address without proof, but does not count it as plus", () => {
    const credential = basicCredential();
    credential.addSection("residentialAddress", {
      source: "EXTERNAL_DB",
      street: "Main St",
      city: "New York",
      country: "US",
    });

    expect(() => credential.checkValidity()).not.toThrow();
    expect(credential.level()).toBe("basic");

    expect(() =>
      new KycV3().addSection("residentialAddress", {
        source: "bogus" as never,
        street: "Main St",
        city: "New York",
        country: "US",
      }),
    ).toThrow(/source/);
  });

  it("requires a currency alongside each source-of-wealth amount", () => {
    expect(() =>
      new KycV3().addSection("sourceOfWealth", {
        source: "VERIFIED",
        type: "SALARY",
        yearlyGrossIncome: "LESS_THAN_20000",
      }),
    ).toThrow(/yearlyGrossIncomeCurrency/);

    expect(() =>
      new KycV3().addSection("sourceOfWealth", {
        source: "VERIFIED",
        type: "SALARY",
        approximateNetWorth: "UP_TO_25000",
      }),
    ).toThrow(/approximateNetWorthCurrency/);

    expect(() =>
      new KycV3().addSection("sourceOfWealth", {
        source: "VERIFIED",
        type: "SALARY",
        yearlyGrossIncome: "LESS_THAN_20000",
        yearlyGrossIncomeCurrency: "EUR",
      }),
    ).not.toThrow();
  });

  it("rejects values outside an enum, and out-of-range scores", () => {
    expect(() =>
      new KycV3().addSection("edd", {
        occupation: "ASTRONAUT" as never,
        sourceOfFundsSource: "VERIFIED",
      }),
    ).toThrow(/occupation/);

    expect(() =>
      new KycV3().addSection("screening", {
        source: "DB",
        sanctionsCheckResult: "CLEAR",
        pepCheckResult: "CLEAR",
        pepConfidenceScore: 101,
      }),
    ).toThrow(/pepConfidenceScore/);
  });

  it("requires the type and name of a selfie or source-of-wealth proof file", () => {
    expect(() =>
      new KycV3().addSection("biometric", { selfieFile: Buffer.from("Selfie") } as never),
    ).toThrow(/selfieFileType.*selfieFileName|selfieFileName.*selfieFileType/);

    expect(() =>
      new KycV3().addSection("sourceOfWealth", {
        source: "VERIFIED",
        type: "SALARY",
        sourceOfWealthProofFile: Buffer.from("Proof"),
      }),
    ).toThrow(/sourceOfWealthProofFileType.*sourceOfWealthProofFileName/);

    expect(() =>
      new KycV3().addSection("sourceOfWealth", {
        source: "VERIFIED",
        type: "SALARY",
        sourceOfWealthProofFile: Buffer.from("Proof"),
        sourceOfWealthProofFileType: "not a mime type",
        sourceOfWealthProofFileName: "wealth.pdf",
      }),
    ).toThrow(/sourceOfWealthProofFileType/);
  });

  it("rejects a field that's not part of the schema", () => {
    expect(() =>
      new KycV3().addSection("person", {
        firstName: "John",
        nationality: "US",
        dateOfBirth: new Date("1990-01-01"),
        // @ts-expect-error - this field is not part of the schema
        unexpectedJsonLdField: "breaks-json-ld",
      }),
    ).toThrow(/unexpectedJsonLdField/);
  });

  it("rejects an unparseable date", () => {
    expect(() =>
      new KycV3().addSection("person", {
        firstName: "John",
        nationality: "US",
        dateOfBirth: "not-a-date" as never,
      }),
    ).toThrow(/dateOfBirth/);
  });

  it("checks sections for extra fields even when validation is skipped", () => {
    const cases = [
      { section: "contact", knownFields: { email: 123 } },
      { section: "biometric", knownFields: { selfieFile: "not-a-buffer" } },
      { section: "residentialAddress", knownFields: { street: 123 } },
      { section: "screening", knownFields: { sanctionsCheckResult: "not-a-real-result" } },
      { section: "onboarding", knownFields: { employmentStatus: "not-a-real-status" } },
      { section: "edd", knownFields: { occupation: "not-a-real-occupation" } },
      { section: "sourceOfWealth", knownFields: { type: "not-a-real-type" } },
    ] as const;

    for (const { section, knownFields } of cases) {
      expect(() => new KycV3().addSection(section, knownFields as never, false)).not.toThrow();

      expect(() =>
        new KycV3().addSection(
          section,
          { ...knownFields, unexpectedJsonLdField: "breaks-json-ld" } as never,
          false,
        ),
      ).toThrow(`Unexpected ${section} fields: unexpectedJsonLdField`);
    }
  });

  it("accepts a date in either form, and leaves omitted fields alone", () => {
    const credential = basicCredential();
    credential.setEnvelope({
      id: "https://issuer.example/credentials/123",
      issued: new Date("2022-01-01").toISOString() as never,
    });

    expect(credential.envelope.issued).toEqual(new Date("2022-01-01"));
    // A field left out of the second call keeps the value the first one set.
    expect(credential.envelope.approvedAt).toEqual(new Date("2022-01-02"));
    expect(credential.envelope.level).toBeUndefined();
  });

  it("rejects unknown envelope fields", () => {
    expect(() => new KycV3().setEnvelope({ id: "x", bogus: 1 } as never)).toThrow(
      "Unexpected envelope fields: bogus",
    );
  });
});

describe("KycV3 derived fields", () => {
  it("derives level and kycLevel on serialize when omitted from the envelope", () => {
    const credential = basicCredential();
    credential.addSection("biometric", {
      selfieFile: Buffer.from("Selfie"),
      selfieFileType: "image/jpeg",
      source: "LIVENESS",
      provider: "FaceTec",
      selfieFileName: "selfie.jpg",
      selfieMatch: 99,
    });
    credential.addSection("contact", { email: "john@example.com" });

    expect(credential.envelope.level).toBeUndefined();
    expect(credential.envelope.kycLevel).toBeUndefined();

    credential.serializeSubject();

    expect(credential.envelope.level).toBe("basic+liveness+email");
    expect(credential.envelope.kycLevel).toBe(1);
  });

  it("derives expirationDate from the document when the caller omits it", () => {
    const credential = new KycV3();
    credential.setEnvelope({ id: "https://issuer.example/credentials/123" });
    credential.setSubject({ id: "uuid:abc" });
    credential.addSection("person", {
      firstName: "John",
      nationality: "US",
      dateOfBirth: new Date("1990-01-01"),
    });
    credential.addSection("idDocument", {
      type: "PASSPORT",
      number: "123456789",
      country: "US",
      dateOfExpiry: new Date("2030-06-01"),
      frontFile: Buffer.from("Front"),
      frontFileType: "image/jpeg",
      frontFileName: "front.jpg",
    });

    credential.checkValidity();

    expect(credential.envelope.expirationDate).toEqual(new Date("2030-06-01"));
  });

  // cspell:disable
  it("transliterates names in their original script without serializing the Latin form", async () => {
    registerTransliteration(() => import("transliteration"));

    const credential = basicCredential();
    credential.addSection("person", {
      firstName: "Юлия",
      familyName: "Müller",
      fatherName: "Αλέξανδρος",
      nationality: "DE",
      dateOfBirth: new Date("1990-01-01"),
    });

    credential.addSection("residentialAddress", {
      source: "MANUAL",
      street: "вулиця Хрещатик",
      houseNumber: "22",
      additionalAddressInfo: "квартира 5",
      city: "Київ",
      country: "UA",
    });

    // Each marked field as [<field>Icao, await <field>Latin].
    const siblings = async ({ person, residentialAddress: address }: KycV3["subject"]) => ({
      firstName: [person?.firstNameIcao, await person?.firstNameLatin],
      familyName: [person?.familyNameIcao, await person?.familyNameLatin],
      fatherName: [person?.fatherNameIcao, await person?.fatherNameLatin],
      middleName: [person?.middleNameIcao, await person?.middleNameLatin],
      street: [address?.streetIcao, await address?.streetLatin],
      additionalAddressInfo: [
        address?.additionalAddressInfoIcao,
        await address?.additionalAddressInfoLatin,
      ],
      city: [address?.cityIcao, await address?.cityLatin],
    });
    const expected = {
      firstName: ["Iuliia", "Yuliya"],
      familyName: ["Mueller", "Muller"],
      // ICAO has no Greek table; an absent field has neither form.
      fatherName: [undefined, "Alexandros"],
      middleName: [undefined, undefined],
      street: ["vulitsia Khreshchatik", "vulicya Hreshchatik"],
      additionalAddressInfo: ["kvartira 5", "kvartira 5"],
      city: ["Kiiv", "Kiyiv"],
    };

    expect(await siblings(credential.subject)).toEqual(expected);
    expect(
      Object.keys(credential.subject.person ?? {}).filter((key) => /latin|icao/i.test(key)),
    ).toEqual([]);

    const serialized = credential.serializeSubject();
    expect(serialized.personFirstName).toBe("Юлия");
    expect(Object.keys(serialized).filter((key) => /latin|icao/i.test(key))).toEqual([]);

    const roundTrip = new KycV3();
    await roundTrip.deserialize(serializedCredential(serialized));

    expect(await siblings(roundTrip.subject)).toEqual(expected);
  });
  // cspell:enable

  it("reaches plus and kycLevel 3 with a verified address, SOW and onboarding", () => {
    const credential = basicCredential();
    credential.addSection("biometric", {
      selfieFile: Buffer.from("Selfie"),
      selfieFileType: "image/jpeg",
      source: "LIVENESS",
      provider: "FaceTec",
      selfieFileName: "selfie.jpg",
      selfieMatch: 99,
    });
    credential.addSection("residentialAddress", {
      source: "PROOF_OF_ADDRESS",
      street: "Main St",
      city: "New York",
      country: "US",
      proofCategory: "UTILITY_BILL",
      proofDateOfIssue: new Date("2021-01-01"),
      proofFile: Buffer.from("Proof"),
      proofFileType: "image/jpeg",
      proofFileName: "proof.jpg",
    });
    credential.addSection("sourceOfWealth", { source: "VERIFIED", type: "SALARY" });
    credential.addSection("onboarding", {
      intendedUse: "INVESTING",
      employmentStatus: "EMPLOYED",
      expectedMonthlyTransactionCount: "LESS_THAN_5",
      expectedMonthlyTransactionVolume: "MORE_THAN_500_LESS_THAN_2000",
      expectedMonthlyTransactionVolumeCurrency: "EUR",
    });

    expect(credential.level()).toBe("plus+liveness+sow+onboarding");
    expect(credential.kycLevel()).toBe(3);

    expect(credential.publicNotes()).toEqual({
      type: "kyc",
      level: "plus+liveness+sow+onboarding",
      kycLevel: 3,
      claims: {
        identity: "VERIFIED",
        liveness: "LIVENESS",
        address: "PROOF_OF_ADDRESS",
        sow: "VERIFIED",
        onboarding: "MANUAL",
      },
    });

    // A self-attested source of wealth stays in the credential but earns neither "sow" nor kycLevel 3.
    credential.addSection("sourceOfWealth", { source: "MANUAL", type: "SALARY" });
    expect(credential.level()).toBe("plus+liveness+onboarding");
    expect(credential.kycLevel()).toBe(2);
    expect(credential.serializeSubject()).toMatchObject({ sourceOfWealthSource: "MANUAL" });

    // ...but a consumer that accepts self-attested data can still find it through the claims.
    const publicNotes = credential.publicNotes();
    expect(publicNotes.claims).toMatchObject({ sow: "MANUAL" });
    expect(matchClaims({ sow: ["VERIFIED", "MANUAL"] }, publicNotes)).toBe(true);
    expect(matchClaims({ sow: ["VERIFIED"] }, publicNotes)).toBe(false);
  });

  it("leaves a MANUAL source of funds out of the level", () => {
    const credential = basicCredential();
    credential.addSection("edd", {
      sourceOfFundsCategory: "SALARY",
      sourceOfFundsSource: "MANUAL",
    });

    expect(credential.level()).toBe("basic");
    expect(credential.claims()).toEqual({ identity: "VERIFIED", edd: "MANUAL" });
  });

  it("requires the source of funds only with a proof file", () => {
    const credential = basicCredential();
    credential.addSection("edd", { sourceOfFundsCategory: "SALARY" });
    expect(credential.level()).toBe("basic+edd");
    expect(credential.claims()).toMatchObject({ edd: "MANUAL" });

    expect(() =>
      new KycV3().addSection("edd", {
        sourceOfFundsCategory: "SALARY",
        sourceOfFundsProofFile: Buffer.from("Funds"),
        sourceOfFundsProofFileType: "application/pdf",
        sourceOfFundsProofFileName: "funds.pdf",
      }),
    ).toThrow(/sourceOfFundsSource/);
  });

  it("requires the source of a screening", () => {
    expect(() =>
      new KycV3().addSection("screening", {
        sanctionsCheckResult: "CLEAR",
        pepCheckResult: "CLEAR",
      } as never),
    ).toThrow(/source/);
  });

  it("requires the source of a source of wealth", () => {
    expect(() => new KycV3().addSection("sourceOfWealth", { type: "SALARY" } as never)).toThrow(
      /source/,
    );
    expect(() =>
      new KycV3().addSection("sourceOfWealth", { source: "GPS" as never, type: "SALARY" }),
    ).toThrow(/source/);
  });
});

describe("KycV3 serialization", () => {
  it("flattens every section into the credential subject", () => {
    const credential = new KycV3();

    credential.setEnvelope({
      id: "https://issuer.example/credentials/123",
      issued: new Date("2022-01-01"),
      approvedAt: new Date("2022-01-02"),
      expirationDate: new Date("2030-01-01"),
    });

    credential.setSubject({ id: "uuid:abc" });
    credential.addSection("person", {
      firstName: "John",
      familyName: "Doe",
      gender: "M",
      nationality: "US",
      dateOfBirth: new Date("1990-01-01"),
      placeOfBirth: "New York, NY",
    });
    credential.addSection("idDocument", {
      type: "PASSPORT",
      number: "123456789",
      country: "US",
      dateOfIssue: new Date("2020-01-01"),
      dateOfExpiry: new Date("2030-01-01"),
      issuingAuthority: "US Department of State",
      frontFile: Buffer.from("Front"),
      frontFileType: "image/jpeg",
      frontFileName: "front.jpg",
      backFile: Buffer.from("Back"),
      backFileType: "image/jpeg",
      backFileName: "back.jpg",
      // cspell:disable-next-line
      mrzLine1: "P<USADOE<<JOHN<<<<<<<<<<<<<<<<<<<<<<<<",
    });
    credential.addSection("contact", { email: "john@example.com", phoneNumber: "+1234567890" });
    credential.addSection("biometric", {
      selfieFile: Buffer.from("Selfie"),
      selfieFileType: "image/jpeg",
      source: "LIVENESS",
      provider: "FaceTec",
      selfieFileName: "selfie.jpg",
      selfieMatch: 99,
    });
    credential.addSection("residentialAddress", {
      source: "PROOF_OF_ADDRESS",
      street: "Main St",
      city: "New York",
      country: "US",
      proofCategory: "UTILITY_BILL",
      proofDateOfIssue: new Date("2021-01-01"),
      proofFile: Buffer.from("Proof"),
      proofFileType: "image/jpeg",
      proofFileName: "proof.jpg",
      ipCountry: "US",
    });
    credential.addSection("screening", {
      source: "DB",
      sanctionsCheckResult: "CLEAR",
      sanctionsConfidenceScore: 95,
      pepCheckResult: "NOT_CHECKED",
      pepConfidenceScore: 10,
    });
    credential.addSection("edd", {
      occupation: "REAL_ESTATE",
      sourceOfFundsCategory: "SALARY",
      sourceOfFundsSource: "VERIFIED",
      sourceOfFundsProofFile: Buffer.from("Funds"),
      sourceOfFundsProofFileType: "application/pdf",
      sourceOfFundsProofFileName: "funds.pdf",
    });
    credential.addSection("sourceOfWealth", {
      source: "VERIFIED",
      type: "SALARY",
      yearlyGrossIncome: "LESS_THAN_20000",
      yearlyGrossIncomeCurrency: "EUR",
      approximateNetWorth: "UP_TO_25000",
      approximateNetWorthCurrency: "EUR",
      sourceOfWealthProofFile: Buffer.from("Proof"),
      sourceOfWealthProofFileType: "application/pdf",
      sourceOfWealthProofFileName: "wealth.pdf",
    });
    credential.addSection("onboarding", {
      intendedUse: "INVESTING",
      employmentStatus: "EMPLOYED",
      expectedMonthlyTransactionCount: "LESS_THAN_5",
      expectedMonthlyTransactionVolume: "MORE_THAN_500_LESS_THAN_2000",
      expectedMonthlyTransactionVolumeCurrency: "EUR",
    });

    const level = "plus+liveness+email+phoneNumber+edd+sow+screening+onboarding";

    expect(credential.level()).toBe(level);
    expect(credential.kycLevel()).toBe(3);
    expect(() => credential.checkValidity()).not.toThrow();

    expect(credential.publicNotes()).toEqual({
      type: "kyc",
      level,
      kycLevel: 3,
      claims: {
        identity: "VERIFIED",
        liveness: "LIVENESS",
        address: "PROOF_OF_ADDRESS",
        email: "VERIFIED",
        phoneNumber: "VERIFIED",
        edd: "VERIFIED",
        sow: "VERIFIED",
        screening: "DB",
        onboarding: "MANUAL",
      },
    });

    expect(credential.serializeEnvelope()).toEqual({
      id: "https://issuer.example/credentials/123",
      level: level,
      kycLevel: 3,
      issued: new Date("2022-01-01").toISOString(),
      approvedAt: new Date("2022-01-02").toISOString(),
      expirationDate: new Date("2030-01-01").toISOString(),
    });

    expect(credential.serializeSubject()).toEqual({
      "@context": [
        "https://idos-network.github.io/idos-sdk-js/credentials/idos-credential-subject-v3.json",
      ],
      id: "uuid:abc",
      personFirstName: "John",
      personFamilyName: "Doe",
      personGender: "M",
      personNationality: "US",
      personDateOfBirth: new Date("1990-01-01").toISOString(),
      personPlaceOfBirth: "New York, NY",
      idDocumentType: "PASSPORT",
      idDocumentNumber: "123456789",
      idDocumentCountry: "US",
      idDocumentDateOfIssue: new Date("2020-01-01").toISOString(),
      idDocumentDateOfExpiry: new Date("2030-01-01").toISOString(),
      idDocumentIssuingAuthority: "US Department of State",
      idDocumentFrontFile: fileToBase85(Buffer.from("Front")),
      idDocumentFrontFileType: "image/jpeg",
      idDocumentFrontFileName: "front.jpg",
      idDocumentBackFile: fileToBase85(Buffer.from("Back")),
      idDocumentBackFileType: "image/jpeg",
      idDocumentBackFileName: "back.jpg",
      // cspell:disable-next-line
      idDocumentMrzLine1: "P<USADOE<<JOHN<<<<<<<<<<<<<<<<<<<<<<<<",
      contactEmail: "john@example.com",
      contactPhoneNumber: "+1234567890",
      biometricSelfieFile: fileToBase85(Buffer.from("Selfie")),
      biometricSelfieFileType: "image/jpeg",
      biometricSource: "LIVENESS",
      biometricProvider: "FaceTec",
      biometricSelfieFileName: "selfie.jpg",
      biometricSelfieMatch: 99,
      residentialAddressSource: "PROOF_OF_ADDRESS",
      residentialAddressStreet: "Main St",
      residentialAddressCity: "New York",
      residentialAddressCountry: "US",
      residentialAddressProofCategory: "UTILITY_BILL",
      residentialAddressProofDateOfIssue: new Date("2021-01-01").toISOString(),
      residentialAddressProofFile: fileToBase85(Buffer.from("Proof")),
      residentialAddressProofFileType: "image/jpeg",
      residentialAddressProofFileName: "proof.jpg",
      residentialAddressIpCountry: "US",
      screeningSource: "DB",
      screeningSanctionsCheckResult: "CLEAR",
      screeningSanctionsConfidenceScore: 95,
      screeningPepCheckResult: "NOT_CHECKED",
      screeningPepConfidenceScore: 10,
      eddOccupation: "REAL_ESTATE",
      eddSourceOfFundsCategory: "SALARY",
      eddSourceOfFundsSource: "VERIFIED",
      eddSourceOfFundsProofFile: fileToBase85(Buffer.from("Funds")),
      eddSourceOfFundsProofFileType: "application/pdf",
      eddSourceOfFundsProofFileName: "funds.pdf",
      sourceOfWealthSource: "VERIFIED",
      sourceOfWealthType: "SALARY",
      sourceOfWealthYearlyGrossIncome: "LESS_THAN_20000",
      sourceOfWealthYearlyGrossIncomeCurrency: "EUR",
      sourceOfWealthApproximateNetWorth: "UP_TO_25000",
      sourceOfWealthApproximateNetWorthCurrency: "EUR",
      sourceOfWealthSourceOfWealthProofFile: fileToBase85(Buffer.from("Proof")),
      sourceOfWealthSourceOfWealthProofFileType: "application/pdf",
      sourceOfWealthSourceOfWealthProofFileName: "wealth.pdf",
      onboardingIntendedUse: "INVESTING",
      onboardingEmploymentStatus: "EMPLOYED",
      onboardingExpectedMonthlyTransactionCount: "LESS_THAN_5",
      onboardingExpectedMonthlyTransactionVolume: "MORE_THAN_500_LESS_THAN_2000",
      onboardingExpectedMonthlyTransactionVolumeCurrency: "EUR",
    });
  });

  it("omits absent optional fields rather than emitting undefined", () => {
    const serialized = basicCredential().serializeSubject();

    expect("personMiddleName" in serialized).toBe(false);
    expect("idDocumentBackFile" in serialized).toBe(false);
    expect("residentialAddressStreet" in serialized).toBe(false);
  });
});

describe("KycV3 deserialization", () => {
  it("deserializes flat envelope and subject fields", async () => {
    const credential = new KycV3();

    await credential.deserialize(
      serializedCredential({
        "@context": [
          "https://idos-network.github.io/idos-sdk-js/credentials/idos-credential-subject-v3.json",
        ],
        id: "uuid:abc",
        personFirstName: "John",
        personFamilyName: "Doe",
        personNationality: "US",
        personDateOfBirth: new Date("1990-01-01").toISOString(),
        idDocumentType: "PASSPORT",
        idDocumentNumber: "123456789",
        idDocumentCountry: "US",
        idDocumentFrontFile: fileToBase85(Buffer.from("Front")),
        eddSourceOfFundsSource: "VERIFIED",
        eddSourceOfFundsProofFile: fileToBase85(Buffer.from("Funds")),
        onboardingIntendedUse: "INVESTING",
        onboardingEmploymentStatus: "EMPLOYED",
        onboardingExpectedMonthlyTransactionCount: "LESS_THAN_5",
        onboardingExpectedMonthlyTransactionVolume: "MORE_THAN_500_LESS_THAN_2000",
        onboardingExpectedMonthlyTransactionVolumeCurrency: "EUR",
      }),
    );

    expect(credential.envelope).toEqual({
      id: "https://issuer.example/credentials/123",
      level: "basic+liveness",
      kycLevel: 1,
      issued: new Date("2022-01-01"),
      approvedAt: new Date("2022-01-02"),
      expirationDate: new Date("2030-01-01"),
    });

    expect(credential.subject.person?.dateOfBirth).toEqual(new Date("1990-01-01"));
    expect(credential.subject.idDocument?.frontFile.toString()).toBe("Front");
    expect(credential.subject.edd?.sourceOfFundsProofFile?.toString()).toBe("Funds");
    expect(credential.subject.onboarding?.employmentStatus).toBe("EMPLOYED");
    expect(credential.subject.onboarding?.expectedMonthlyTransactionCount).toBe("LESS_THAN_5");

    // Sections absent from the wire stay absent rather than becoming empty objects.
    expect(credential.subject.biometric).toBeUndefined();
    expect(credential.subject.screening).toBeUndefined();
  });

  it("round-trips an unverified address", async () => {
    const credential = basicCredential();
    credential.addSection("biometric", {
      selfieFile: Buffer.from("Selfie"),
      selfieFileType: "image/jpeg",
      source: "LIVENESS",
      provider: "FaceTec",
      selfieFileName: "selfie.jpg",
      selfieMatch: 99,
    });
    credential.addSection("residentialAddress", {
      source: "MANUAL",
      street: "Oak Ave",
      houseNumber: "42",
      flatNumber: "7B",
      city: "Boston",
      postalCode: "02108",
      country: "US",
    });

    expect(credential.level()).toBe("basic+liveness");
    expect(credential.kycLevel()).toBe(1);

    const serialized = credential.serializeSubject();
    expect(serialized.residentialAddressSource).toBe("MANUAL");
    expect("residentialAddressProofCategory" in serialized).toBe(false);
    expect("residentialAddressProofFile" in serialized).toBe(false);

    const roundTrip = new KycV3();
    await roundTrip.deserialize(serializedCredential(serialized));

    expect(roundTrip.subject.residentialAddress).toEqual({
      source: "MANUAL",
      street: "Oak Ave",
      houseNumber: "42",
      flatNumber: "7B",
      city: "Boston",
      postalCode: "02108",
      country: "US",
    });
  });

  it("rejects a wire key the subject does not declare", async () => {
    await expect(
      new KycV3().deserialize(
        serializedCredential({
          "@context": ["https://example.com/whatever"],
          id: "uuid:abc",
          personFirstName: "John",
          personNationality: "US",
          personDateOfBirth: new Date("1990-01-01").toISOString(),
          idDocumentType: "PASSPORT",
          idDocumentNumber: "123456789",
          idDocumentCountry: "US",
          idDocumentFrontFile: fileToBase85(Buffer.from("Front")),
          unexpectedJsonLdField: "breaks-json-ld",
        }),
      ),
    ).rejects.toThrow("Unexpected subject fields: unexpectedJsonLdField");
  });

  it("drops the credential's own keys rather than reading them as fields", async () => {
    const credential = new KycV3();

    await credential.deserialize(
      serializedCredential({
        "@context": ["https://example.com/whatever"],
        id: "uuid:abc",
        personFirstName: "John",
        personNationality: "US",
        personDateOfBirth: new Date("1990-01-01").toISOString(),
        idDocumentType: "PASSPORT",
        idDocumentNumber: "123456789",
        idDocumentCountry: "US",
        idDocumentFrontFile: fileToBase85(Buffer.from("Front")),
      }),
    );

    // The subject's `@context` is accepted, but is not one of its fields.
    expect(credential.subject).not.toHaveProperty("@context");
    expect(credential.envelope).not.toHaveProperty("proof");
    expect(credential.envelope).not.toHaveProperty("issuanceDate");
    expect(credential.envelope).not.toHaveProperty("@context");
  });

  it("reports a file that is not valid ascii85 instead of silently dropping it", async () => {
    const credential = new KycV3();

    await credential.deserialize(
      serializedCredential({
        id: "uuid:abc",
        personFirstName: "John",
        personNationality: "US",
        personDateOfBirth: new Date("1990-01-01").toISOString(),
        idDocumentType: "PASSPORT",
        idDocumentNumber: "123456789",
        idDocumentCountry: "US",
        idDocumentFrontFile: "not-ascii85",
      }),
    );

    expect(() => credential.checkValidity()).toThrow(/frontFile/);
  });
});
