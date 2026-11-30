
import { z } from "zod";

export const updateClaimDocumentSchema = z
  .object({
    expectedVersionNumber: z.number().int().positive(),

    subject: z.string().trim().min(3).max(250).optional(),

    openingStatement: z.string().trim().min(2).max(2000).optional(),

    incidentDescription: z.string().trim().min(10).max(5000).optional(),

    requestedResolutionText: z
      .string()
      .trim()
      .min(10)
      .max(3000)
      .optional(),

    closingStatement: z.string().trim().min(2).max(1000).optional(),

    evidenceChecklist: z
      .array(z.string().trim().min(2).max(200))
      .max(12)
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      Object.keys(data).some(
        (key) => key !== "expectedVersionNumber",
      ),
    {
      message: "At least one document field must be updated.",
    },
  );

export type UpdateClaimDocumentInput = z.infer<
  typeof updateClaimDocumentSchema
>;
