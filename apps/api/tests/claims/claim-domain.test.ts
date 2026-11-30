import assert from "node:assert/strict";
import test from "node:test";

import { calculateClaimFinancials } from "../../src/modules/claims/claim.calculations.js";
import { createClaimDraftInputSchema } from "../../src/modules/claims/claim.validation.js";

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