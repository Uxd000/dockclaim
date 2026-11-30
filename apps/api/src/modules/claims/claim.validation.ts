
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

/**
 * Claude-generated supplier communication.
 *
 * Supplier contact details and discrepancy figures are deliberately
 * excluded. They are retrieved or calculated by DockClaim.
 */
export const claimDocumentDraftSchema = z.object({
  subject: z.string().trim().min(3).max(250),

  openingStatement: z.string().trim().min(2).max(2000),

  incidentDescription: z.string().trim().min(10).max(5000),

  requestedResolutionText: z.string().trim().min(10).max(3000),

  closingStatement: z.string().trim().min(2).max(1000),

  evidenceChecklist: z
    .array(
      z.string().trim().min(2).max(200),
    )
    .max(12)
    .default([]),
});

export type ClaimDocumentDraftInput = z.infer<
  typeof claimDocumentDraftSchema
>;

export const createClaimDraftInputSchema = z
  .object({
    supplierName: z.string().trim().min(2).max(180),

    purchaseOrderNumber: z.string().trim().min(1).max(80),

    itemDescription: z.string().trim().min(1).max(200),

    // Expected quantity for this specific delivery.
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

    requestedRemedy: z.string().trim().min(1).max(500).optional(),

    // Every new claim must have an editable supplier communication draft.
    documentDraft: claimDocumentDraftSchema,

    idempotencyKey: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .optional(),
  })
  .superRefine((input, ctx) => {
    const accountedQuantity =
      input.goodQuantity +
      input.damagedQuantity +
      input.missingQuantity;

    const discrepancyQuantity =
      input.damagedQuantity + input.missingQuantity;

    // Every unit in the expected delivery must be accounted for.
    if (accountedQuantity !== input.orderedQuantity) {
      ctx.addIssue({
        code: "custom",
        path: ["goodQuantity"],
        message:
          "Good, damaged and missing quantities must equal the expected delivery quantity.",
      });
    }

    if (discrepancyQuantity <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["damagedQuantity"],
        message: "A claim must contain at least one discrepancy.",
      });
    }

    // Financial validation remains deterministic and server-side.
    const unitPrice = new Prisma.Decimal(String(input.unitPrice));

    const claimValue = unitPrice.mul(discrepancyQuantity);

    if (claimValue.greaterThan(MAX_CLAIM_VALUE)) {
      ctx.addIssue({
        code: "custom",
        path: ["unitPrice"],
        message: "Calculated claim value exceeds the supported limit.",
      });
    }
  });

export type CreateClaimDraftInput = z.infer<
  typeof createClaimDraftInputSchema
>;
