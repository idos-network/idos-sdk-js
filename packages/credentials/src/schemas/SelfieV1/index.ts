import { IsDefined, IsString } from "class-validator";

import type { Claims } from "../../utils";
import type { PublicNotes } from "../types";

import {
  CONTEXT_IDOS_CREDENTIAL_V1_SELFIE,
  CONTEXT_IDOS_CREDENTIAL_V2_IDOS_HOST,
} from "../../utils/loader";
import { EnvelopeV2 } from "../Envelope";
import { Biometric } from "../KycV3/Biometric";
import { Section } from "../utils";
import { VerifiableCredentialBase } from "../VerifiableCredential";

/*
 * A selfie and nothing else: no person, no ID document. It makes no identity claim, so it is
 * never a KYC credential, whatever its biometric source.
 */
export class Subject {
  @IsString()
  id: string;

  @Section(() => Biometric)
  @IsDefined()
  biometric: Biometric;
}

/**
 * A credential for a selfie alone, e.g. one retaken in a step-up check. KYC v4's `biometric`
 * fields and IRIs, under a subject context of its own and the v2 envelope under the idOS URL.
 */
export class SelfieV1 extends VerifiableCredentialBase<EnvelopeV2, Subject> {
  static readonly envelopeContext: string = CONTEXT_IDOS_CREDENTIAL_V2_IDOS_HOST;
  static readonly subjectContext: string = CONTEXT_IDOS_CREDENTIAL_V1_SELFIE;

  constructor() {
    super(EnvelopeV2, Subject);
  }

  /**
   * The KYC level scheme with nothing verified about the person: `unverified`, plus `liveness`
   * after a liveness check. A request for `basic` or `plus` never matches it.
   */
  override level(): string {
    return this.subject.biometric?.source === "LIVENESS" ? "unverified+liveness" : "unverified";
  }

  /** As `KycV3.claims()` reports its biometric section. Never an identity claim. */
  claims(): Claims {
    const { biometric } = this.subject;

    return biometric ? { liveness: biometric.source } : {};
  }

  override publicNotes(): PublicNotes {
    return { type: "selfie", level: this.level(), claims: this.claims() };
  }

  /** A KYC level is a claim about the person, which a selfie alone does not make. */
  override checkValidity(): void {
    super.checkValidity();

    if (this.envelope.kycLevel !== undefined) {
      throw new Error("A selfie credential has no kycLevel");
    }
  }
}
