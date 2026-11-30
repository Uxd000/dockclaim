import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";

import type { UpdateClaimInput } from "./claim.update.schema.js";
import { ClaimServiceError } from "./claim.errors.js";

type UpdateClaimCommand = {
  organizationId: string;
  actorUserId: string;
  actorType: "HUMAN" | "MCP";
  claimId: string;
  input: UpdateClaimInput;
};

const updatedClaimSelection = {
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

export async function updateClaimDetails(
  command: UpdateClaimCommand,
) {
  return prisma.$transaction(async (tx) => {
    // 1. Verify the acting user.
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
        "The acting user does not exist or is inactive.",
        401,
      );
    }

    // 2. Find the claim within the organization.
    const existingClaim = await tx.claim.findFirst({
      where: {
        id: command.claimId,
        organizationId: command.organizationId,
      },
      select: {
        id: true,
        status: true,
        requestedRemedy: true,
        notes: true,
        assigneeId: true,
        updatedAt: true,
      },
    });

    if (!existingClaim) {
      throw new ClaimServiceError(
        "CLAIM_NOT_FOUND",
        "Claim not found.",
        404,
      );
    }

    const data: Prisma.ClaimUncheckedUpdateManyInput = {};
    const changedFields: string[] = [];

    // 3. Update requested remedy if changed.
    if (
      command.input.requestedRemedy !== undefined &&
      command.input.requestedRemedy !== existingClaim.requestedRemedy
    ) {
      data.requestedRemedy = command.input.requestedRemedy;
      changedFields.push("requestedRemedy");
    }

    // 4. Update notes if changed.
    if (
      command.input.notes !== undefined &&
      command.input.notes !== existingClaim.notes
    ) {
      data.notes = command.input.notes;
      changedFields.push("notes");
    }

    // 5. Resolve a new assignee if requested.
    let newAssigneeId = existingClaim.assigneeId;
    let assignmentChanged = false;

    if (command.input.assigneeName !== undefined) {
      if (command.input.assigneeName === null) {
        newAssigneeId = null;
      } else {
        const matches = await tx.user.findMany({
          where: {
            organizationId: command.organizationId,
            isActive: true,
            name: {
              equals: command.input.assigneeName,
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
            `Assignee "${command.input.assigneeName}" was not found.`,
            404,
          );
        }

        if (matches.length > 1) {
          throw new ClaimServiceError(
            "ASSIGNEE_AMBIGUOUS",
            `Multiple users match "${command.input.assigneeName}".`,
            409,
          );
        }

        newAssigneeId = matches[0]!.id;
      }

      assignmentChanged =
        newAssigneeId !== existingClaim.assigneeId;

      if (assignmentChanged) {
        data.assigneeId = newAssigneeId;
        changedFields.push("assignee");
      }
    }

    // 6. Avoid unnecessary database writes.
    if (changedFields.length === 0) {
      return tx.claim.findFirstOrThrow({
        where: {
          id: existingClaim.id,
          organizationId: command.organizationId,
        },
        select: updatedClaimSelection,
      });
    }

    // 7. Update only if the record hasn't changed concurrently.
    const updateResult = await tx.claim.updateMany({
      where: {
        id: existingClaim.id,
        organizationId: command.organizationId,
        status: existingClaim.status,
        updatedAt: existingClaim.updatedAt,
      },
      data,
    });

    if (updateResult.count !== 1) {
      throw new ClaimServiceError(
        "CLAIM_STATE_CONFLICT",
        "The claim was modified by another request. Refresh and try again.",
        409,
      );
    }

    // 8. Record the edit in the audit trail.
    await tx.auditEvent.create({
      data: {
        organizationId: command.organizationId,
        claimId: existingClaim.id,
        actorType: command.actorType,
        actorUserId: actor.id,
        action: "CLAIM_UPDATED",
        metadata: {
          changedFields,
        },
      },
    });

    // 9. Record assignment changes separately.
    if (assignmentChanged) {
      await tx.auditEvent.create({
        data: {
          organizationId: command.organizationId,
          claimId: existingClaim.id,
          actorType: command.actorType,
          actorUserId: actor.id,
          action: "CLAIM_ASSIGNED",
          metadata: {
            previousAssigneeId: existingClaim.assigneeId,
            newAssigneeId,
          },
        },
      });
    }

    // 10. Return the updated claim.
    return tx.claim.findFirstOrThrow({
      where: {
        id: existingClaim.id,
        organizationId: command.organizationId,
      },
      select: updatedClaimSelection,
    });
  });
}