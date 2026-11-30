import assert from "node:assert/strict";
import test from "node:test";

import { ClaimStatus } from "../../src/generated/prisma/client.js";

import { calculateClaimFinancials } from "../../src/modules/claims/claim.calculations.js";

import { createClaimDraftInputSchema } from "../../src/modules/claims/claim.validation.js";

import { isAllowedClaimTransition } from "../../src/modules/claims/claim.transitions.js";

// ============================================================
// TEST FIXTURES
// ============================================================

const validInput = {
  supplierName: "ABC Components",
  purchaseOrderNumber: "PO-104",
  itemDescription: "Bearings",
  orderedQuantity: 100,
  goodQuantity: 96,
  damagedQuantity: 2,
  missingQuantity: 2,
  unitPrice: "1000.00",
  assigneeName: "Rahul",
};

// ============================================================
// CLAIM CALCULATION TESTS
// ============================================================

test("calculates discrepancy and claim value correctly", () => {
  const input = createClaimDraftInputSchema.parse(validInput);
  const result = calculateClaimFinancials(input);

  assert.equal(result.discrepancyQuantity, 4);
  assert.equal(result.claimValue.toFixed(2), "4000.00");
});

test("supports decimal unit prices accurately", () => {
  const input = createClaimDraftInputSchema.parse({
    ...validInput,
    unitPrice: "1000.25",
  });

  const result = calculateClaimFinancials(input);

  assert.equal(result.claimValue.toFixed(2), "4001.00");
});

// ============================================================
// CLAIM VALIDATION TESTS
// ============================================================

test("rejects quantities exceeding ordered quantity", () => {
  const result = createClaimDraftInputSchema.safeParse({
    ...validInput,
    goodQuantity: 98,
  });

  assert.equal(result.success, false);
});

test("rejects claims without any discrepancy", () => {
  const result = createClaimDraftInputSchema.safeParse({
    ...validInput,
    goodQuantity: 100,
    damagedQuantity: 0,
    missingQuantity: 0,
  });

  assert.equal(result.success, false);
});

test("rejects negative quantities", () => {
  const result = createClaimDraftInputSchema.safeParse({
    ...validInput,
    damagedQuantity: -1,
  });

  assert.equal(result.success, false);
});

test("rejects unit prices with more than two decimal places", () => {
  const result = createClaimDraftInputSchema.safeParse({
    ...validInput,
    unitPrice: "1000.257",
  });

  assert.equal(result.success, false);
});

// ============================================================
// CLAIM LIFECYCLE TESTS
// ============================================================

test("allows DRAFT to SUBMITTED", () => {
  assert.equal(
    isAllowedClaimTransition(
      ClaimStatus.DRAFT,
      ClaimStatus.SUBMITTED,
    ),
    true,
  );
});

test("allows SUBMITTED to SUPPLIER_RESPONDED", () => {
  assert.equal(
    isAllowedClaimTransition(
      ClaimStatus.SUBMITTED,
      ClaimStatus.SUPPLIER_RESPONDED,
    ),
    true,
  );
});

test("allows SUPPLIER_RESPONDED to RESOLVED", () => {
  assert.equal(
    isAllowedClaimTransition(
      ClaimStatus.SUPPLIER_RESPONDED,
      ClaimStatus.RESOLVED,
    ),
    true,
  );
});

test("allows SUBMITTED to REJECTED", () => {
  assert.equal(
    isAllowedClaimTransition(
      ClaimStatus.SUBMITTED,
      ClaimStatus.REJECTED,
    ),
    true,
  );
});

test("rejects DRAFT to RESOLVED", () => {
  assert.equal(
    isAllowedClaimTransition(
      ClaimStatus.DRAFT,
      ClaimStatus.RESOLVED,
    ),
    false,
  );
});

test("prevents transitions from terminal states", () => {
  assert.equal(
    isAllowedClaimTransition(
      ClaimStatus.RESOLVED,
      ClaimStatus.SUBMITTED,
    ),
    false,
  );

  assert.equal(
    isAllowedClaimTransition(
      ClaimStatus.REJECTED,
      ClaimStatus.SUBMITTED,
    ),
    false,
  );
});