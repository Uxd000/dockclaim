
import { prisma } from "../../lib/prisma.js";

import type { UpdateClaimDocumentInput } from "./claim.document.schema.js";
import { ClaimServiceError } from "./claim.errors.js";

type CreateDocumentVersionCommand = {
  organizationId: string;
  actorUserId: string;
  claimId: string;
  input: UpdateClaimDocumentInput;
};

export async function createClaimDocumentVersion(
  command: CreateDocumentVersionCommand,
) {
  return prisma.$transaction(async (tx) => {
    // 1. Verify the acting user belongs to this organization.

    const actor = await tx.user.findFirst({
      where: {
        id: command.actorUserId,
        organizationId: command.organizationId,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (!actor) {
      throw new ClaimServiceError(
        "ACTOR_NOT_FOUND",
        "The acting user does not exist or is inactive.",
        401,
      );
    }

    // 2. Find the claim within the authenticated organization.

    const claim = await tx.claim.findFirst({
      where: {
        id: command.claimId,
        organizationId: command.organizationId,
      },
      select: {
        id: true,
        claimNumber: true,
        status: true,
        document: {
          select: {
            id: true,
            currentVersionNumber: true,
          },
        },
      },
    });

    if (!claim) {
      throw new ClaimServiceError(
        "CLAIM_NOT_FOUND",
        "Claim not found.",
        404,
      );
    }

    // 3. Only draft claims can be edited.

    if (claim.status !== "DRAFT") {
      throw new ClaimServiceError(
        "CLAIM_NOT_EDITABLE",
        "Supplier communication can only be edited while the claim is in DRAFT status.",
        409,
      );
    }

    if (!claim.document) {
      throw new ClaimServiceError(
        "CLAIM_DOCUMENT_NOT_FOUND",
        "The supplier communication document does not exist.",
        404,
      );
    }

    const document = claim.document;

    // 4. Check optimistic concurrency.

    if (
      document.currentVersionNumber !==
      command.input.expectedVersionNumber
    ) {
      throw new ClaimServiceError(
        "DOCUMENT_VERSION_CONFLICT",
        "The document has changed since it was loaded. Refresh and try again.",
        409,
      );
    }

    const currentVersion =
      await tx.claimDocumentVersion.findUnique({
        where: {
          documentId_versionNumber: {
            documentId: document.id,
            versionNumber: command.input.expectedVersionNumber,
          },
        },
      });

    if (!currentVersion) {
      throw new ClaimServiceError(
        "CLAIM_DOCUMENT_VERSION_NOT_FOUND",
        "The current document version could not be found.",
        404,
      );
    }

    const nextVersionNumber =
      document.currentVersionNumber + 1;

    // 5. Atomically advance the version number only if the claim
    // remains a draft and the expected version is still current.

    const updateResult = await tx.claimDocument.updateMany({
      where: {
        id: document.id,
        organizationId: command.organizationId,
        currentVersionNumber: command.input.expectedVersionNumber,
        claim: {
          is: {
            status: "DRAFT",
          },
        },
      },
      data: {
        currentVersionNumber: nextVersionNumber,
      },
    });

    if (updateResult.count !== 1) {
      throw new ClaimServiceError(
        "DOCUMENT_VERSION_CONFLICT",
        "The claim or document was modified concurrently. Refresh and try again.",
        409,
      );
    }

    // 6. Create a new immutable document version.
    // Original supplier details and calculated figures are preserved.

    const version = await tx.claimDocumentVersion.create({
      data: {
        organizationId: command.organizationId,
        documentId: document.id,
        versionNumber: nextVersionNumber,

        subject:
          command.input.subject ?? currentVersion.subject,

        recipientName: currentVersion.recipientName,
        recipientEmail: currentVersion.recipientEmail,

        openingStatement:
          command.input.openingStatement ??
          currentVersion.openingStatement,

        incidentDescription:
          command.input.incidentDescription ??
          currentVersion.incidentDescription,

        discrepancySummary:
          currentVersion.discrepancySummary,

        requestedResolutionText:
          command.input.requestedResolutionText ??
          currentVersion.requestedResolutionText,

        closingStatement:
          command.input.closingStatement ??
          currentVersion.closingStatement,

        evidenceChecklist:
          command.input.evidenceChecklist ??
          currentVersion.evidenceChecklist,

        actorType: "HUMAN",
        createdById: actor.id,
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
      },
    });

    // 7. Record the document revision in the audit trail.

    await tx.auditEvent.create({
      data: {
        organizationId: command.organizationId,
        claimId: claim.id,
        actorType: "HUMAN",
        actorUserId: actor.id,
        action: "CLAIM_DOCUMENT_VERSION_CREATED",
        metadata: {
          claimNumber: claim.claimNumber,
          documentId: document.id,
          versionNumber: nextVersionNumber,
          previousVersionNumber: document.currentVersionNumber,
          editedBy: actor.name,
        },
      },
    });

    // 8. Return the persisted version.

    return {
      documentId: document.id,
      currentVersionNumber: nextVersionNumber,
      version,
    };
  });
}
