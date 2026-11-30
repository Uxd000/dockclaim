
export type ClaimErrorCode =
  | "ACTOR_NOT_FOUND"
  | "SUPPLIER_NOT_FOUND"
  | "SUPPLIER_INACTIVE"
  | "ASSIGNEE_NOT_FOUND"
  | "ASSIGNEE_AMBIGUOUS"
  | "IDEMPOTENCY_CONFLICT"
  | "CLAIM_NOT_FOUND"
  | "INVALID_STATUS_TRANSITION"
  | "CLAIM_STATE_CONFLICT"
  | "CLAIM_NOT_EDITABLE"
  | "CLAIM_DOCUMENT_NOT_FOUND"
  | "DOCUMENT_VERSION_CONFLICT"
  | "CLAIM_DOCUMENT_VERSION_NOT_FOUND";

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
