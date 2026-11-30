import { Prisma } from "../../generated/prisma/client.js";
import {
  MAX_CLAIM_VALUE,
} from "./claim.constants.js";
import type { CreateClaimDraftInput } from "./claim.validation.js";

export function calculateClaimFinancials(
  input: Pick<
    CreateClaimDraftInput,
    "damagedQuantity" | "missingQuantity" | "unitPrice"
  >,
) {
  const discrepancyQuantity =
    input.damagedQuantity + input.missingQuantity;

  const unitPrice = new Prisma.Decimal(
    String(input.unitPrice),
  );

  const claimValue = unitPrice.mul(discrepancyQuantity);

  if (claimValue.greaterThan(MAX_CLAIM_VALUE)) {
    throw new Error("Calculated claim value exceeds supported limit");
  }

  return {
    discrepancyQuantity,
    unitPrice,
    claimValue,
  };
}