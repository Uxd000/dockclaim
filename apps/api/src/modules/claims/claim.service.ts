import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";

import { calculateClaimFinancials } from "./claim.calculations.js";
import {
  createClaimDraftInputSchema,
  type CreateClaimDraftInput,
} from "./claim.validation.js";

import { ClaimServiceError } from "./claim.errors.js";

type CreateClaimDraftCommand = {
  organizationId: string;
  actorUserId: string;
  actorType: "HUMAN" | "MCP";
  input: unknown;
};

function normalizeName(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const claimSelection = {
  id: true,
  claimNumber: true,
  purchaseOrderNumber: true,
  itemDescription: true,
  orderedQuantity: true,
  goodQuantity: true,
  damagedQuantity: true,
  missingQuantity: true,
  discrepancyQuantity: true,
  unitPrice: true,
  claimValue: true,
  status: true,
  requestedRemedy: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  supplier: {
    select: {
      id: true,
      name: true,
      normalizedName: true,
      email: true,
      phone: true,
    },
  },
  assignee: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
} as const;

type SelectedClaim = Prisma.ClaimGetPayload<{
  select: typeof claimSelection;
}>;

function requestMatchesExistingClaim(
  existing: SelectedClaim,
  input: CreateClaimDraftInput,
): boolean {
  const requestedAssignee = input.assigneeName
    ? normalizeName(input.assigneeName)
    : null;

  const existingAssignee = existing.assignee
    ? normalizeName(existing.assignee.name)
    : null;

  return (
    existing.supplier.normalizedName ===
      normalizeName(input.supplierName) &&
    existing.purchaseOrderNumber === input.purchaseOrderNumber &&
    existing.itemDescription === input.itemDescription &&
    existing.orderedQuantity === input.orderedQuantity &&
    existing.goodQuantity === input.goodQuantity &&
    existing.damagedQuantity === input.damagedQuantity &&
    existing.missingQuantity === input.missingQuantity &&
    existing.unitPrice.equals(String(input.unitPrice)) &&
    existingAssignee === requestedAssignee
  );
}

export async function createClaimDraft(
  command: CreateClaimDraftCommand,
) {
  const input = createClaimDraftInputSchema.parse(command.input);

  const supplierNormalizedName = normalizeName(input.supplierName);

  const financials = calculateClaimFinancials(input);

  const findExistingByIdempotencyKey = async (
    organizationId: string,
    idempotencyKey: string,
  ) => {
    return prisma.claim.findUnique({
      where: {
        organizationId_idempotencyKey: {
          organizationId,
          idempotencyKey,
        },
      },
      select: claimSelection,
    });
  };

  try {
    return await prisma.$transaction(async (tx) => {
      // 1. Verify the acting user belongs to this organization.
      const actor = await tx.user.findFirst({
        where: {
          id: command.actorUserId,
          organizationId: command.organizationId,
          isActive: true,
        },
        select: {
          id: true,
        },
      });

      if (!actor) {
        throw new ClaimServiceError(
          "ACTOR_NOT_FOUND",
          "The acting user does not exist or is not active in this organization.",
          401,
        );
      }

      // 2. Resolve an existing supplier.
      const supplier = await tx.supplier.findUnique({
        where: {
          organizationId_normalizedName: {
            organizationId: command.organizationId,
            normalizedName: supplierNormalizedName,
          },
        },
      });

      if (!supplier) {
        throw new ClaimServiceError(
          "SUPPLIER_NOT_FOUND",
          `Supplier "${input.supplierName}" was not found.`,
          404,
        );
      }

      if (supplier.status !== "ACTIVE") {
        throw new ClaimServiceError(
          "SUPPLIER_INACTIVE",
          "The supplier is inactive.",
          409,
        );
      }

      // 3. Resolve the assignee, if provided.
      let assigneeId: string | null = null;

      if (input.assigneeName) {
        const matches = await tx.user.findMany({
          where: {
            organizationId: command.organizationId,
            isActive: true,
            name: {
              equals: input.assigneeName,
              mode: "insensitive",
            },
          },
          select: {
            id: true,
            name: true,
          },
          take: 2,
        });

        if (matches.length === 0) {
          throw new ClaimServiceError(
            "ASSIGNEE_NOT_FOUND",
            `Assignee "${input.assigneeName}" was not found.`,
            404,
          );
        }

        if (matches.length > 1) {
          throw new ClaimServiceError(
            "ASSIGNEE_AMBIGUOUS",
            `Multiple users match "${input.assigneeName}". Use a unique assignee name.`,
            409,
          );
        }

        assigneeId = matches[0]!.id;
      }

      // 4. Check for an existing idempotent request.
      if (input.idempotencyKey) {
        const existing = await tx.claim.findUnique({
          where: {
            organizationId_idempotencyKey: {
              organizationId: command.organizationId,
              idempotencyKey: input.idempotencyKey,
            },
          },
          select: claimSelection,
        });

        if (existing) {
          if (!requestMatchesExistingClaim(existing, input)) {
            throw new ClaimServiceError(
              "IDEMPOTENCY_CONFLICT",
              "This idempotency key was already used for a different claim request.",
              409,
            );
          }

          return {
            claim: existing,
            idempotentReplay: true,
          };
        }
      }

      // 5. Generate a claim number using an atomic sequence.
      const year = new Date().getUTCFullYear();

      const sequence = await tx.claimSequence.upsert({
        where: {
          organizationId_year: {
            organizationId: command.organizationId,
            year,
          },
        },
        create: {
          organizationId: command.organizationId,
          year,
          lastValue: 1,
        },
        update: {
          lastValue: {
            increment: 1,
          },
        },
      });

      const claimNumber =
        `DC-${year}-${String(sequence.lastValue).padStart(3, "0")}`;

      // 6. Persist the claim.
      const claim = await tx.claim.create({
        data: {
          organizationId: command.organizationId,
          claimNumber,
          supplierId: supplier.id,
          purchaseOrderNumber: input.purchaseOrderNumber,
          itemDescription: input.itemDescription,

          orderedQuantity: input.orderedQuantity,
          goodQuantity: input.goodQuantity,
          damagedQuantity: input.damagedQuantity,
          missingQuantity: input.missingQuantity,

          discrepancyQuantity: financials.discrepancyQuantity,
          unitPrice: financials.unitPrice,
          claimValue: financials.claimValue,

          assigneeId,
          createdById: actor.id,

          idempotencyKey: input.idempotencyKey ?? null,
        },
        select: claimSelection,
      });

      // 7. Record claim creation in the audit trail.
      await tx.auditEvent.create({
        data: {
          organizationId: command.organizationId,
          claimId: claim.id,
          actorType: command.actorType,
          actorUserId: actor.id,
          action: "CLAIM_CREATED",
          metadata: {
            claimNumber,
            source: command.actorType,
            discrepancyQuantity: financials.discrepancyQuantity,
            claimValue: financials.claimValue.toFixed(2),
          },
        },
      });

      // Record the initial assignment separately.
      if (assigneeId && claim.assignee) {
        await tx.auditEvent.create({
          data: {
            organizationId: command.organizationId,
            claimId: claim.id,
            actorType: command.actorType,
            actorUserId: actor.id,
            action: "CLAIM_ASSIGNED",
            metadata: {
              assigneeId,
              assigneeName: claim.assignee.name,
            },
          },
        });
      }

      return {
        claim,
        idempotentReplay: false,
      };
    });
  } catch (error) {
    // Handle concurrent duplicate requests.
    if (
      input.idempotencyKey &&
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const existing = await findExistingByIdempotencyKey(
        command.organizationId,
        input.idempotencyKey,
      );

      if (existing) {
        if (!requestMatchesExistingClaim(existing, input)) {
          throw new ClaimServiceError(
            "IDEMPOTENCY_CONFLICT",
            "This idempotency key was already used for a different claim request.",
            409,
          );
        }

        return {
          claim: existing,
          idempotentReplay: true,
        };
      }
    }

    throw error;
  }
}