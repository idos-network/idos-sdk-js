import type { Claims } from "../../utils";

import {
  CONTEXT_IDOS_CREDENTIAL_V2_IDOS_HOST,
  CONTEXT_IDOS_CREDENTIAL_V4_SUBJECT,
} from "../../utils/loader";
import { KycV3 } from "../KycV3";
import { Subject } from "./Subject";

/**
 * KycV3's fields under a subject context that gives every field an explicit IRI in the idOS
 * vocabulary, and the same envelope under the idOS URL. The KYC v3 context is closed, so v4's
 * new fields live in its own subject classes (`./Subject`, `./Person`).
 */
export class KycV4 extends KycV3<Subject> {
  static override readonly envelopeContext: string = CONTEXT_IDOS_CREDENTIAL_V2_IDOS_HOST;
  static override readonly subjectContext: string = CONTEXT_IDOS_CREDENTIAL_V4_SUBJECT;

  constructor() {
    super(Subject);
  }

  override claims(): Claims {
    const claims = super.claims();
    // A TIN without a source predates the field and counts as self-attested, as in v3.
    if (claims.tin) claims.tin = this.subject.person?.taxIdSource ?? "MANUAL";
    return claims;
  }
}
