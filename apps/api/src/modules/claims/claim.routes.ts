
import { Router, type Response } from "express";
import { z } from "zod";

import type { ClaimStatus } from "../../generated/prisma/client.js";

import { requireAuth } from "../../middleware/require-auth.js";

import {
  createClaimDocumentVersion,
} from "./claim.document.service.js";

import {
  updateClaimDocumentSchema,
} from "./claim.document.schema.js";

import {
  createClaimDraft,
  transitionClaimStatus,
} from "./claim.service.js";

import {
  createClaimDraftInputSchema,
} from "./claim.validation.js";

import {
  listClaims,
  getClaimById,
} from "./claim.read.service.js";

import {
  updateClaimDetails,
} from "./claim.update.service.js";

import {
  updateClaimSchema,
} from "./claim.update.schema.js";

import {
  ClaimServiceError,
} from "./claim.errors.js";

// ============================================================
// ROUTER SETUP
// ============================================================

export const claimRouter = Router();

// All claim endpoints require authentication.
claimRouter.use(requireAuth);

// ============================================================
// VALIDATION
// ============================================================

const statusSchema = z.enum([
  "DRAFT",
  "SUBMITTED",
  "SUPPLIER_RESPONDED",
  "RESOLVED",
  "REJECTED",
]);

// ============================================================
// ERROR HANDLING
// ============================================================

function respondWithClaimError(
  res: Response,
  error: unknown,
): boolean {
  if (error instanceof ClaimServiceError) {
    res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
      },
    });

    return true;
  }

  return false;
}

// ============================================================
// POST /api/claims
// CREATE CLAIM
// ============================================================

claimRouter.post("/", async (req, res) => {
  const body =
    req.body &&
    typeof req.body === "object" &&
    !Array.isArray(req.body)
      ? (req.body as Record<string, unknown>)
      : {};

  const parsed = createClaimDraftInputSchema.safeParse({
    ...body,
    idempotencyKey:
      req.get("Idempotency-Key") ?? body.idempotencyKey,
  });

  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid claim information.",
        details: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  try {
    const result = await createClaimDraft({
      organizationId: req.dockClaimAuth!.organizationId,
      actorUserId: req.dockClaimAuth!.userId,
      actorType: "HUMAN",
      input: parsed.data,
    });

    res.status(result.idempotentReplay ? 200 : 201).json({
      claim: result.claim,
      idempotentReplay: result.idempotentReplay,
    });
  } catch (error) {
    if (respondWithClaimError(res, error)) return;

    throw error;
  }
});

// ============================================================
// GET /api/claims
// LIST CLAIMS
// ============================================================

claimRouter.get("/", async (req, res) => {
  const rawStatus = req.query.status;

  let status: ClaimStatus | undefined;

  if (rawStatus !== undefined) {
    const parsed = statusSchema.safeParse(rawStatus);

    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid claim status filter.",
        },
      });
      return;
    }

    status = parsed.data;
  }

  const claims = await listClaims(
    req.dockClaimAuth!.organizationId,
    status,
  );

  res.status(200).json({
    claims,
    count: claims.length,
  });
});

// ============================================================
// GET /api/claims/:id
// GET CLAIM DETAILS, DOCUMENT AND AUDIT HISTORY
// ============================================================

claimRouter.get("/:id", async (req, res) => {
  const claim = await getClaimById(
    req.dockClaimAuth!.organizationId,
    req.params.id,
  );

  if (!claim) {
    res.status(404).json({
      error: {
        code: "CLAIM_NOT_FOUND",
        message: "Claim not found.",
      },
    });
    return;
  }

  res.status(200).json({ claim });
});

// ============================================================
// PATCH /api/claims/:id/document
// CREATE A NEW SUPPLIER DOCUMENT VERSION
// ============================================================

claimRouter.patch("/:id/document", async (req, res) => {
  const parsed = updateClaimDocumentSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid supplier document update.",
        details: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  try {
    const result = await createClaimDocumentVersion({
      organizationId: req.dockClaimAuth!.organizationId,
      actorUserId: req.dockClaimAuth!.userId,
      claimId: req.params.id,
      input: parsed.data,
    });

    res.status(201).json({
      success: true,
      document: result,
    });
  } catch (error) {
    if (respondWithClaimError(res, error)) return;

    throw error;
  }
});

// ============================================================
// PATCH /api/claims/:id
// UPDATE CLAIM DETAILS
// ============================================================

claimRouter.patch("/:id", async (req, res) => {
  const parsed = updateClaimSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid claim update.",
        details: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  try {
    const claim = await updateClaimDetails({
      organizationId: req.dockClaimAuth!.organizationId,
      actorUserId: req.dockClaimAuth!.userId,
      actorType: "HUMAN",
      claimId: req.params.id,
      input: parsed.data,
    });

    res.status(200).json({ claim });
  } catch (error) {
    if (respondWithClaimError(res, error)) return;

    throw error;
  }
});

// ============================================================
// POST /api/claims/:id/status
// TRANSITION CLAIM STATUS
// ============================================================

claimRouter.post("/:id/status", async (req, res) => {
  const parsed = z.object({
    status: statusSchema,
  }).safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid claim status.",
        details: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  try {
    const claim = await transitionClaimStatus({
      organizationId: req.dockClaimAuth!.organizationId,
      actorUserId: req.dockClaimAuth!.userId,
      actorType: "HUMAN",
      claimId: req.params.id,
      targetStatus: parsed.data.status,
    });

    res.status(200).json({ claim });
  } catch (error) {
    if (respondWithClaimError(res, error)) return;

    throw error;
  }
});
