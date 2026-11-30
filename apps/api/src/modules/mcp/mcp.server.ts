import {
  McpServer,
} from "@modelcontextprotocol/server";

import type {
  AuthInfo,
} from "@modelcontextprotocol/server";

import * as z from "zod/v4";

import { createClaimDraft } from "../claims/claim.service.js";

import {
  getClaimById,
  listClaims,
} from "../claims/claim.read.service.js";

type Principal = {
  userId: string;
  organizationId: string;
};

function getPrincipal(authInfo?: AuthInfo): Principal | null {
  const extra = authInfo?.extra;

  if (
    !extra ||
    typeof extra.userId !== "string" ||
    typeof extra.organizationId !== "string"
  ) {
    return null;
  }

  return {
    userId: extra.userId,
    organizationId: extra.organizationId,
  };
}

function successResult(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function errorResult(message: string) {
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(
          {
            success: false,
            error: message,
          },
          null,
          2,
        ),
      },
    ],
  };
}

function caughtErrorResult(error: unknown) {
  if (error instanceof z.ZodError) {
    const message = error.issues
      .map((issue) => {
        const field = issue.path.join(".");
        return field ? `${field}: ${issue.message}` : issue.message;
      })
      .join("; ");

    return errorResult(message);
  }

  if (error instanceof Error && error.name === "ClaimServiceError") {
    return errorResult(error.message);
  }

  console.error("MCP tool execution failed:", error);

  return errorResult("The request could not be completed.");
}

const claimStatusSchema = z.enum([
  "DRAFT",
  "SUBMITTED",
  "SUPPLIER_RESPONDED",
  "RESOLVED",
  "REJECTED",
]);

export function createDockClaimMcpServer(authInfo?: AuthInfo) {
  const server = new McpServer({
    name: "dockclaim",
    version: "1.0.0",
  });

  const principal = getPrincipal(authInfo);

  // ----------------------------------------------------------
  // TOOL 1: CREATE SUPPLIER CLAIM DRAFT
  // ----------------------------------------------------------

  server.registerTool(
    "create_supplier_claim_draft",
    {
      description:
        "Create a draft supplier discrepancy claim in DockClaim. " +
        "The application validates the supplier, quantities, and assignee, " +
        "then calculates the discrepancy and recovery value. " +
        "Use the same idempotencyKey when retrying the same creation request.",
      inputSchema: z.object({
        supplierName: z.string().trim().min(2).max(180),

        purchaseOrderNumber: z.string().trim().min(1).max(80),

        itemDescription: z.string().trim().min(1).max(200),

        orderedQuantity: z.number().int().positive(),

        goodQuantity: z.number().int().min(0),

        damagedQuantity: z.number().int().min(0),

        missingQuantity: z.number().int().min(0),

        unitPrice: z.union([
          z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/),
          z.number().finite().nonnegative(),
        ]),

        assigneeName: z.string().trim().min(1).max(120).optional(),

        idempotencyKey: z.string().trim().min(1).max(128),
      }),
    },
    async (input) => {
      if (!principal) {
        return errorResult("Authentication is required.");
      }

      try {
        const result = await createClaimDraft({
          organizationId: principal.organizationId,
          actorUserId: principal.userId,
          actorType: "MCP",
          input: {
            supplierName: input.supplierName,
            purchaseOrderNumber: input.purchaseOrderNumber,
            itemDescription: input.itemDescription,

            orderedQuantity: input.orderedQuantity,
            goodQuantity: input.goodQuantity,
            damagedQuantity: input.damagedQuantity,
            missingQuantity: input.missingQuantity,

            unitPrice: input.unitPrice,
            idempotencyKey: input.idempotencyKey,

            ...(input.assigneeName
              ? { assigneeName: input.assigneeName }
              : {}),
          },
        });

        const claim = result.claim;

        return successResult({
          success: true,
          idempotentReplay: result.idempotentReplay,
          claim: {
            id: claim.id,
            claimNumber: claim.claimNumber,
            status: claim.status,

            supplier: {
              id: claim.supplier.id,
              name: claim.supplier.name,
            },

            purchaseOrderNumber: claim.purchaseOrderNumber,
            itemDescription: claim.itemDescription,

            orderedQuantity: claim.orderedQuantity,
            goodQuantity: claim.goodQuantity,
            damagedQuantity: claim.damagedQuantity,
            missingQuantity: claim.missingQuantity,

            discrepancyQuantity: claim.discrepancyQuantity,
            unitPrice: claim.unitPrice.toString(),
            claimValue: claim.claimValue.toString(),

            assignee: claim.assignee
              ? {
                  id: claim.assignee.id,
                  name: claim.assignee.name,
                }
              : null,

            createdAt: claim.createdAt.toISOString(),
          },
        });
      } catch (error) {
        return caughtErrorResult(error);
      }
    },
  );

  // ----------------------------------------------------------
  // TOOL 2: LIST SUPPLIER CLAIMS
  // ----------------------------------------------------------

  server.registerTool(
    "list_supplier_claims",
    {
      description:
        "List supplier discrepancy claims belonging to the authenticated organization. " +
        "An optional status can filter the results.",
      inputSchema: z.object({
        status: claimStatusSchema.optional(),
      }),
    },
    async (input) => {
      if (!principal) {
        return errorResult("Authentication is required.");
      }

      try {
        const claims = await listClaims(
          principal.organizationId,
          input.status,
        );

        return successResult({
          success: true,
          count: claims.length,
          claims: claims.map((claim) => ({
            id: claim.id,
            claimNumber: claim.claimNumber,
            supplier: claim.supplier.name,
            purchaseOrderNumber: claim.purchaseOrderNumber,
            itemDescription: claim.itemDescription,
            discrepancyQuantity: claim.discrepancyQuantity,
            claimValue: claim.claimValue.toString(),
            status: claim.status,
            assignee: claim.assignee?.name ?? null,
            createdAt: claim.createdAt.toISOString(),
          })),
        });
      } catch (error) {
        return caughtErrorResult(error);
      }
    },
  );

  // ----------------------------------------------------------
  // TOOL 3: GET SUPPLIER CLAIM
  // ----------------------------------------------------------

  server.registerTool(
    "get_supplier_claim",
    {
      description:
        "Get the full details and audit history of a supplier claim by its claim ID.",
      inputSchema: z.object({
        claimId: z.string().uuid(),
      }),
    },
    async (input) => {
      if (!principal) {
        return errorResult("Authentication is required.");
      }

      try {
        const claim = await getClaimById(
          principal.organizationId,
          input.claimId,
        );

        if (!claim) {
          return errorResult("Claim not found.");
        }

        return successResult({
          success: true,
          claim,
        });
      } catch (error) {
        return caughtErrorResult(error);
      }
    },
  );

  return server;
}