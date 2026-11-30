import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { ClaimStatus } from "../src/generated/prisma/client.js";
import { prisma } from "../src/lib/prisma.js";

import {
  createClaimDraft,
  transitionClaimStatus,
} from "../src/modules/claims/claim.service.js";

import { ClaimServiceError } from "../src/modules/claims/claim.errors.js";

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.toLowerCase();

  if (!adminEmail) {
    throw new Error("SEED_ADMIN_EMAIL is not configured");
  }

  const admin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!admin) {
    throw new Error("Seed administrator was not found");
  }

  let claimId: string | undefined;

  try {
    // Create a temporary claim with a unique idempotency key.
    const result = await createClaimDraft({
      organizationId: admin.organizationId,
      actorUserId: admin.id,
      actorType: "HUMAN",
      input: {
        supplierName: "ABC Components",
        purchaseOrderNumber: "PO-LIFECYCLE-TEST",
        itemDescription: "Bearings",
        orderedQuantity: 100,
        goodQuantity: 96,
        damagedQuantity: 2,
        missingQuantity: 2,
        unitPrice: "1000.00",
        assigneeName: "Rahul",
        idempotencyKey: `lifecycle-check-${randomUUID()}`,
      },
    });

    claimId = result.claim.id;

    assert.equal(result.claim.status, ClaimStatus.DRAFT);

    // Verify that an invalid transition is rejected.
    await assert.rejects(
      () =>
        transitionClaimStatus({
          organizationId: admin.organizationId,
          actorUserId: admin.id,
          actorType: "HUMAN",
          claimId: claimId!,
          targetStatus: ClaimStatus.RESOLVED,
        }),
      (error: unknown) => {
        return (
          error instanceof ClaimServiceError &&
          error.code === "INVALID_STATUS_TRANSITION"
        );
      },
    );

    // Verify the invalid transition did not change the database.
    const unchangedClaim = await prisma.claim.findUnique({
      where: { id: claimId },
      select: { status: true },
    });

    assert.equal(unchangedClaim?.status, ClaimStatus.DRAFT);

    // Verify the complete valid lifecycle.
    const submitted = await transitionClaimStatus({
      organizationId: admin.organizationId,
      actorUserId: admin.id,
      actorType: "HUMAN",
      claimId,
      targetStatus: ClaimStatus.SUBMITTED,
    });

    assert.equal(submitted.status, ClaimStatus.SUBMITTED);

    const responded = await transitionClaimStatus({
      organizationId: admin.organizationId,
      actorUserId: admin.id,
      actorType: "HUMAN",
      claimId,
      targetStatus: ClaimStatus.SUPPLIER_RESPONDED,
    });

    assert.equal(responded.status, ClaimStatus.SUPPLIER_RESPONDED);

    const resolved = await transitionClaimStatus({
      organizationId: admin.organizationId,
      actorUserId: admin.id,
      actorType: "HUMAN",
      claimId,
      targetStatus: ClaimStatus.RESOLVED,
    });

    assert.equal(resolved.status, ClaimStatus.RESOLVED);

    // Verify that all audit events were persisted.
    const auditEvents = await prisma.auditEvent.findMany({
      where: { claimId },
      select: { action: true },
    });

    const recordedActions = new Set(
      auditEvents.map((event) => event.action),
    );

    for (const action of [
      "CLAIM_CREATED",
      "CLAIM_ASSIGNED",
      "CLAIM_SUBMITTED",
      "SUPPLIER_RESPONSE_RECORDED",
      "CLAIM_RESOLVED",
    ] as const) {
      assert.ok(
        recordedActions.has(action),
        `Missing audit action: ${action}`,
      );
    }

    console.log("\nClaim lifecycle integration checks passed.");
    console.log("----------------------------------------");
    console.log(`Claim:       ${resolved.claimNumber}`);
    console.log(`Final status: ${resolved.status}`);
    console.log("Invalid transition: Rejected");
    console.log("Valid transitions: Verified");
    console.log("Audit events: Verified");
    console.log("----------------------------------------");
  } finally {
    // Remove the temporary test claim and its cascading audit records.
    if (claimId) {
      await prisma.claim.deleteMany({
        where: { id: claimId },
      });
    }
  }
}

main()
  .catch((error: unknown) => {
    console.error("Lifecycle integration check failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });