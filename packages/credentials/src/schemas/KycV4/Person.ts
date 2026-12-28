import { IsIn, IsOptional } from "class-validator";

import { TaxIdSources, type TaxIdSource } from "../enums";
import { Person as PersonV3 } from "../KycV3/Person";

export class Person extends PersonV3 {
  /* Where the TIN came from: typed in by the person (MANUAL) or looked up in a database. */
  @IsOptional()
  @IsIn(TaxIdSources)
  taxIdSource?: TaxIdSource;
}
