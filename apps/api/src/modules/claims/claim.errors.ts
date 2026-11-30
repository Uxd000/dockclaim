export type ClaimErrorCode =
  | "ACTOR_NOT_FOUND"
  | "SUPPLIER_NOT_FOUND"
  | "SUPPLIER_INACTIVE"
  | "ASSIGNEE_NOT_FOUND"
  | "ASSIGNEE_AMBIGUOUS"
  | "IDEMPOTENCY_CONFLICT"
  | "CLAIM_NOT_FOUND"
  | "INVALID_STATUS_TRANSITION"
  | "CLAIM_STATE_CONFLICT";

export class ClaimServiceError extends Error {
  constructor(
    public readonly code: ClaimErrorCode,
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "ClaimServiceError";
  }
}