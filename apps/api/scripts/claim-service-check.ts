import assert from "node:assert/strict";

import { prisma } from "../src/lib/prisma.js";
import { createClaimDraft } from "../src/modules/claims/claim.service.js";
import { ClaimServiceError } from "../src/modules/claims/claim.errors.js";

async function main() {
  const admin = await prisma.user.findUnique({
    where: {
      email: process.env.SEED_ADMIN_EMAIL!.toLowerCase(),
    },
  });

  if (!admin) {
    throw new Error("Seed administrator was not found");
  }

  const input = {
    supplierName: "ABC Components",
    purchaseOrderNumber: "PO-104",
    itemDescription: "Bearings",
    orderedQuantity: 100,
    goodQuantity: 96,
    damagedQuantity: 2,
    missingQuantity: 2,
    unitPrice: "1000.00",
    assigneeName: "Rahul",
    idempotencyKey: "dockclaim-po104-demo-v1",
  };

  const command = {
    organizationId: admin.organizationId,
    actorUserId: admin.id,
    actorType: "MCP" as const,
    input,
  };

  // First request should create the claim.
  const first = await createClaimDraft(command);

  assert.equal(first.claim.discrepancyQuantity, 4);
  assert.equal(first.claim.claimValue.toFixed(2), "4000.00");
  assert.equal(first.claim.status, "DRAFT");
  assert.equal(first.claim.supplier.name, "ABC Components");
  assert.equal(first.claim.assignee?.name, "Rahul");

  // Second identical request should return the same claim.
  const second = await createClaimDraft(command);

  assert.equal(second.claim.id, first.claim.id);
  assert.equal(second.idempotentReplay, true);

  // The same key must not accept a different request.
  let conflictDetected = false;

  try {
    await createClaimDraft({
      ...command,
      input: {
        ...input,
        purchaseOrderNumber: "PO-999",
      },
    });
  } catch (error) {
    conflictDetected =
      error instanceof ClaimServiceError &&
      error.code === "IDEMPOTENCY_CONFLICT";
  }

  assert.equal(conflictDetected, true);

  // Verify only one creation audit event exists.
  const creationAuditCount = await prisma.auditEvent.count({
    where: {
      claimId: first.claim.id,
      action: "CLAIM_CREATED",
    },
  });

  assert.equal(creationAuditCount, 1);

  console.log("\nClaim service integration checks passed.");
  console.log("----------------------------------------");
  console.log(`Claim:       ${first.claim.claimNumber}`);
  console.log(`Supplier:    ${first.claim.supplier.name}`);
  console.log(`Assignee:    ${first.claim.assignee?.name}`);
  console.log(`Discrepancy: ${first.claim.discrepancyQuantity}`);
  console.log(`Value:       INR ${first.claim.claimValue.toFixed(2)}`);
  console.log(`Status:      ${first.claim.status}`);
  console.log("Idempotency: Verified");
  console.log("Audit:       Verified");
  console.log("----------------------------------------");
}

main()
  .catch((error: unknown) => {
    console.error("Claim service verification failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });