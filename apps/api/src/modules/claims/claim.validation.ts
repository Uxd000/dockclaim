import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";
import {
  MAX_CLAIM_VALUE,
  MAX_QUANTITY,
} from "./claim.constants.js";

const unitPriceSchema = z
  .union([
    z.string().trim().regex(
      /^\d{1,12}(\.\d{1,2})?$/,
      "Unit price must have up to 12 integer digits and 2 decimal places",
    ),
    z.number().finite().nonnegative(),
  ])
  .superRefine((value, ctx) => {
    const price = new Prisma.Decimal(String(value));

    if (price.decimalPlaces() > 2) {
      ctx.addIssue({
        code: "custom",
        message: "Unit price cannot have more than 2 decimal places",
      });
    }

    if (price.greaterThan(MAX_CLAIM_VALUE)) {
      ctx.addIssue({
        code: "custom",
        message: "Unit price exceeds the supported limit",
      });
    }
  });

export const createClaimDraftInputSchema = z
  .object({
    supplierName: z.string().trim().min(2).max(180),

    purchaseOrderNumber: z.string().trim().min(1).max(80),

    itemDescription: z.string().trim().min(1).max(200),

    orderedQuantity: z
      .number()
      .int()
      .positive()
      .max(MAX_QUANTITY),

    goodQuantity: z
      .number()
      .int()
      .min(0)
      .max(MAX_QUANTITY),

    damagedQuantity: z
      .number()
      .int()
      .min(0)
      .max(MAX_QUANTITY),

    missingQuantity: z
      .number()
      .int()
      .min(0)
      .max(MAX_QUANTITY),

    unitPrice: unitPriceSchema,

    assigneeName: z.string().trim().min(1).max(120).optional(),

    idempotencyKey: z.string().trim().min(1).max(128).optional(),
  })
  .superRefine((input, ctx) => {
    const receivedQuantity =
      input.goodQuantity +
      input.damagedQuantity +
      input.missingQuantity;

    const discrepancyQuantity =
      input.damagedQuantity + input.missingQuantity;

    if (receivedQuantity > input.orderedQuantity) {
      ctx.addIssue({
        code: "custom",
        path: ["goodQuantity"],
        message:
          "Good, damaged and missing quantities cannot exceed ordered quantity",
      });
    }

    if (discrepancyQuantity <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["damagedQuantity"],
        message: "A claim must contain at least one discrepancy",
      });
    }

    const unitPrice = new Prisma.Decimal(String(input.unitPrice));

    const claimValue = unitPrice.mul(discrepancyQuantity);

    if (claimValue.greaterThan(MAX_CLAIM_VALUE)) {
      ctx.addIssue({
        code: "custom",
        path: ["unitPrice"],
        message: "Calculated claim value exceeds the supported limit",
      });
    }
  });

export type CreateClaimDraftInput = z.infer<
  typeof createClaimDraftInputSchema
>;