
import { ClaimStatus } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";

// ============================================================
// LIST CLAIMS
// ============================================================

export async function listClaims(
  organizationId: string,
  status?: ClaimStatus,
) {
  return prisma.claim.findMany({
    where: {
      organizationId,
      ...(status ? { status } : {}),
    },
    orderBy: {
      updatedAt: "desc",
    },
    take: 100,
    select: {
      id: true,
      claimNumber: true,
      purchaseOrderNumber: true,
      itemDescription: true,
      discrepancyQuantity: true,
      claimValue: true,
      status: true,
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
        },
      },
    },
  });
}

// ============================================================
// GET CLAIM DETAILS, DOCUMENT AND AUDIT HISTORY
// ============================================================

export async function getClaimById(
  organizationId: string,
  claimId: string,
) {
  return prisma.claim.findFirst({
    where: {
      id: claimId,
      organizationId,
    },
    select: {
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
          contactName: true,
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

      createdBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },

      // Supplier communication document and its revision history.
      document: {
        select: {
          id: true,
          currentVersionNumber: true,
          createdAt: true,
          updatedAt: true,

          versions: {
            where: {
              organizationId,
            },
            orderBy: {
              versionNumber: "desc",
            },
            select: {
              id: true,
              versionNumber: true,

              subject: true,
              recipientName: true,
              recipientEmail: true,

              openingStatement: true,
              incidentDescription: true,
              discrepancySummary: true,
              requestedResolutionText: true,
              closingStatement: true,

              evidenceChecklist: true,

              actorType: true,
              createdById: true,
              createdAt: true,

              createdBy: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
            },
          },
        },
      },

      // Existing claim audit history.
      auditEvents: {
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          actorType: true,
          action: true,
          metadata: true,
          createdAt: true,

          actorUser: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  });
}
