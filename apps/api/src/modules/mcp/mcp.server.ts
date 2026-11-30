import { McpServer } from "@modelcontextprotocol/server";
import type { AuthInfo } from "@modelcontextprotocol/server";

import * as z from "zod/v4";

import { createClaimDraft } from "../claims/claim.service.js";

import {
  getClaimById,
  listClaims,
} from "../claims/claim.read.service.js";

// ============================================================
// AUTHENTICATED PRINCIPAL
// ============================================================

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

// ============================================================
// EVALUATOR TOOL RESTRICTIONS
// ============================================================

const EVALUATOR_ALLOWED_TOOLS = [
  "create_supplier_claim_draft",
  "list_supplier_claims",
  "get_supplier_claim",
] as const;

function createToolAccessChecker(authInfo?: AuthInfo) {
  const extra = authInfo?.extra as
    | Record<string, unknown>
    | undefined;

  const isEvaluatorToken =
    extra?.authType === "MCP_EVALUATOR";

  const tokenAllowedTools = Array.isArray(extra?.allowedTools)
    ? extra.allowedTools.filter(
        (tool): tool is string => typeof tool === "string",
      )
    : [];

  const evaluatorAllowlist = new Set<string>(
    EVALUATOR_ALLOWED_TOOLS,
  );

  return (toolName: string): boolean => {
    // Normal JWT users retain existing tool access.
    if (!isEvaluatorToken) {
      return true;
    }

    // Evaluator tokens must satisfy both the application
    // allowlist and the token's database-stored permissions.
    return (
      evaluatorAllowlist.has(toolName) &&
      tokenAllowedTools.includes(toolName)
    );
  };
}

// ============================================================
// MCP RESPONSE HELPERS
// ============================================================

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

// ============================================================
// SHARED SCHEMAS
// ============================================================

const claimStatusSchema = z.enum([
  "DRAFT",
  "SUBMITTED",
  "SUPPLIER_RESPONDED",
  "RESOLVED",
  "REJECTED",
]);

const documentDraftSchema = z.object({
  subject: z.string().trim().min(3).max(250),

  openingStatement: z.string().trim().min(2).max(2000),

  incidentDescription: z.string().trim().min(10).max(5000),

  requestedResolutionText: z
    .string()
    .trim()
    .min(10)
    .max(3000),

  closingStatement: z.string().trim().min(2).max(1000),

  evidenceChecklist: z
    .array(z.string().trim().min(2).max(200))
    .max(12)
    .optional(),
});

// ============================================================
// MCP SERVER
// ============================================================

export function createDockClaimMcpServer(authInfo?: AuthInfo) {
  const server = new McpServer({
    name: "dockclaim",
    version: "1.0.0",
  });

  const principal = getPrincipal(authInfo);
  const mayRegisterTool = createToolAccessChecker(authInfo);

  // ----------------------------------------------------------
  // TOOL 1: CREATE SUPPLIER CLAIM AND COMMUNICATION DOCUMENT
  // ----------------------------------------------------------

  if (mayRegisterTool("create_supplier_claim_draft")) {
    server.registerTool(
      "create_supplier_claim_draft",
      {
        description:
          "Create a draft supplier discrepancy claim in DockClaim " +
          "and persist a professional supplier communication document. " +
          "Claude should generate the natural-language document content. " +
          "DockClaim independently validates quantities and calculates " +
          "the discrepancy and recovery value. Supplier contact details " +
          "are obtained from DockClaim's supplier records. " +
          "The claim and initial document version are created atomically. " +
          "Use the same idempotencyKey when retrying the exact same request.",

        inputSchema: {
          supplierName: z.string().trim().min(2).max(180),

          purchaseOrderNumber: z.string().trim().min(1).max(80),

          itemDescription: z.string().trim().min(1).max(200),

          // Expected quantity for this specific delivery.
          orderedQuantity: z.number().int().positive(),

          goodQuantity: z.number().int().min(0),

          damagedQuantity: z.number().int().min(0),

          missingQuantity: z.number().int().min(0),

          unitPrice: z.union([
            z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/),
            z.number().finite().nonnegative(),
          ]),

          assigneeName: z.string().trim().min(1).max(120).optional(),

          requestedRemedy: z.string().trim().min(1).max(500).optional(),

          documentDraft: documentDraftSchema,

          idempotencyKey: z.string().trim().min(1).max(128),
        },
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

              ...(input.requestedRemedy
                ? { requestedRemedy: input.requestedRemedy }
                : {}),

              documentDraft: {
                subject: input.documentDraft.subject,
                openingStatement:
                  input.documentDraft.openingStatement,
                incidentDescription:
                  input.documentDraft.incidentDescription,
                requestedResolutionText:
                  input.documentDraft.requestedResolutionText,
                closingStatement:
                  input.documentDraft.closingStatement,
                evidenceChecklist:
                  input.documentDraft.evidenceChecklist ?? [],
              },
            },
          });

          const claim = result.claim;

          const latestDocumentVersion =
            claim.document?.versions[0] ?? null;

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

              requestedRemedy: claim.requestedRemedy,

              assignee: claim.assignee
                ? {
                    id: claim.assignee.id,
                    name: claim.assignee.name,
                  }
                : null,

              createdAt: claim.createdAt.toISOString(),
            },

            document: claim.document
              ? {
                  id: claim.document.id,
                  currentVersionNumber:
                    claim.document.currentVersionNumber,
                  currentVersion: latestDocumentVersion,
                }
              : null,
          });
        } catch (error) {
          return caughtErrorResult(error);
        }
      },
    );
  }

  // ----------------------------------------------------------
  // TOOL 2: LIST SUPPLIER CLAIMS
  // ----------------------------------------------------------

  if (mayRegisterTool("list_supplier_claims")) {
    server.registerTool(
      "list_supplier_claims",
      {
        description:
          "List supplier discrepancy claims belonging to the authenticated organization. " +
          "An optional status can filter the results.",

        inputSchema: {
          status: claimStatusSchema.optional(),
        },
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
  }

  // ----------------------------------------------------------
  // TOOL 3: GET SUPPLIER CLAIM AND DOCUMENT HISTORY
  // ----------------------------------------------------------

  if (mayRegisterTool("get_supplier_claim")) {
    server.registerTool(
      "get_supplier_claim",
      {
        description:
          "Retrieve a supplier discrepancy claim, its editable supplier " +
          "communication document, document version history and audit history. " +
          "Use this tool to inspect the latest human-edited document version.",

        inputSchema: {
          claimId: z.string().uuid(),
        },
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

          const {
            unitPrice,
            claimValue,
            ...claimData
          } = claim;

          return successResult({
            success: true,

            claim: {
              ...claimData,
              unitPrice: unitPrice.toString(),
              claimValue: claimValue.toString(),
            },
          });
        } catch (error) {
          return caughtErrorResult(error);
        }
      },
    );
  }

  return server;
}