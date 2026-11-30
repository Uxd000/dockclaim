import { Router } from "express";

import { requireAuth } from "../../middleware/require-auth.js";

import {
  createSupplierSchema,
} from "./supplier.schema.js";

import {
  createSupplier,
  listSuppliers,
  SupplierServiceError,
} from "./supplier.service.js";

export const supplierRouter = Router();

supplierRouter.use(requireAuth);

supplierRouter.get("/", async (req, res) => {
  const auth = req.dockClaimAuth!;

  const suppliers = await listSuppliers(auth.organizationId);

  res.json({ suppliers });
});

supplierRouter.post("/", async (req, res) => {
  const auth = req.dockClaimAuth!;

  const parsed = createSupplierSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid supplier information.",
        details: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  try {
    const supplier = await createSupplier(
      auth.organizationId,
      parsed.data,
    );

    res.status(201).json({ supplier });
  } catch (error) {
    if (error instanceof SupplierServiceError) {
      res.status(error.statusCode).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
      return;
    }

    throw error;
  }
});