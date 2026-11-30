import { z } from "zod";

export const createSupplierSchema = z.object({
  name: z.string().trim().min(2).max(180),

  contactName: z.string().trim().max(120).nullable().optional(),

  email: z.string().trim().email().max(255).nullable().optional(),

  phone: z.string().trim().max(30).nullable().optional(),
});

export type CreateSupplierInput = z.infer<
  typeof createSupplierSchema
>;