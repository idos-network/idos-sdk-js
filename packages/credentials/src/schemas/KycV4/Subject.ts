import { IsDefined } from "class-validator";

import { Subject as SubjectV3 } from "../KycV3/Subject";
import { Section } from "../utils";
import { Person } from "./Person";

/** KYC v3's subject, with v4's own `person` section. */
export class Subject extends SubjectV3 {
  @Section(() => Person)
  @IsDefined()
  declare person: Person;
}
