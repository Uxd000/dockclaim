import { z } from "zod";

export const updateClaimSchema = z
  .object({
    requestedRemedy: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional(),

    notes: z
      .string()
      .trim()
      .max(10000)
      .nullable()
      .optional(),

    assigneeName: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      Object.values(data).some((value) => value !== undefined),
    {
      message: "At least one field must be provided.",
    },
  );

export type UpdateClaimInput = z.infer<
  typeof updateClaimSchema
>;