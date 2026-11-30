import {
  AuditAction,
  ClaimStatus,
} from "../../generated/prisma/client.js";

const allowedTransitions: Record<ClaimStatus, readonly ClaimStatus[]> = {
  DRAFT: ["SUBMITTED"],
  SUBMITTED: ["SUPPLIER_RESPONDED", "REJECTED"],
  SUPPLIER_RESPONDED: ["RESOLVED"],
  RESOLVED: [],
  REJECTED: [],
};

export function isAllowedClaimTransition(
  currentStatus: ClaimStatus,
  nextStatus: ClaimStatus,
): boolean {
  return allowedTransitions[currentStatus].includes(nextStatus);
}

export function getClaimTransitionAuditAction(
  nextStatus: ClaimStatus,
): AuditAction {
  switch (nextStatus) {
    case "SUBMITTED":
      return AuditAction.CLAIM_SUBMITTED;

    case "SUPPLIER_RESPONDED":
      return AuditAction.SUPPLIER_RESPONSE_RECORDED;

    case "RESOLVED":
      return AuditAction.CLAIM_RESOLVED;

    case "REJECTED":
      return AuditAction.CLAIM_REJECTED;

    default:
      throw new Error(`Unsupported transition target: ${nextStatus}`);
  }
}