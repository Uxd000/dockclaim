
import { getToken } from "../auth/auth";

// Set VITE_API_BASE_URL to the backend origin in production.
// When unset, the existing relative /api URL is used.
const configuredApiBase =
  import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "");

const API_BASE = configuredApiBase
  ? `${configuredApiBase}/api`
  : "/api";

// ============================================================
// SHARED TYPES
// ============================================================

export type ClaimStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "SUPPLIER_RESPONDED"
  | "RESOLVED"
  | "REJECTED";

export type ActorType = "HUMAN" | "MCP" | "SYSTEM";

export interface Supplier {
  id: string;
  name: string;
}

export interface Assignee {
  id: string;
  name: string;
  email?: string;
}

// ============================================================
// SUPPLIER COMMUNICATION DOCUMENT
// ============================================================

export interface ClaimDocumentVersion {
  id: string;
  versionNumber: number;

  subject: string;
  recipientName: string | null;
  recipientEmail: string | null;

  openingStatement: string;
  incidentDescription: string;
  discrepancySummary: string;
  requestedResolutionText: string;
  closingStatement: string;

  evidenceChecklist: string[];

  actorType: ActorType;
  createdById: string;
  createdAt: string;

  createdBy?: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface ClaimDocument {
  id: string;
  currentVersionNumber: number;
  createdAt: string;
  updatedAt: string;
  versions: ClaimDocumentVersion[];
}

export interface ClaimDocumentUpdate {
  expectedVersionNumber: number;

  subject?: string;
  openingStatement?: string;
  incidentDescription?: string;
  requestedResolutionText?: string;
  closingStatement?: string;
  evidenceChecklist?: string[];
}

// ============================================================
// CLAIM
// ============================================================

export interface Claim {
  id: string;
  claimNumber: string;
  purchaseOrderNumber: string;
  itemDescription: string;

  orderedQuantity?: number;
  goodQuantity?: number;
  damagedQuantity?: number;
  missingQuantity?: number;

  discrepancyQuantity: number;
  unitPrice?: string | number;
  claimValue: string | number;

  status: ClaimStatus;

  requestedRemedy?: string | null;
  notes?: string | null;

  createdAt: string;
  updatedAt?: string;

  supplier?: Supplier | null;
  assignee?: Assignee | null;

  document?: ClaimDocument | null;
}

// ============================================================
// API ERRORS
// ============================================================

interface ApiError {
  error?: {
    code?: string;
    message?: string;
  };
}

// ============================================================
// SHARED REQUEST HANDLER
// ============================================================

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const token = getToken();

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const responseText = await response.text();

  let data: unknown = {};

  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error("The server returned an invalid response.");
    }
  }

  if (!response.ok) {
    const errorData = data as ApiError;

    throw new Error(
      errorData.error?.message ??
        `Request failed (${response.status})`,
    );
  }

  return data as T;
}

// ============================================================
// AUTHENTICATION
// ============================================================

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;

  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    organizationId: string;
  };
}

export async function login(
  email: string,
  password: string,
): Promise<LoginResponse> {
  return request<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

// ============================================================
// CLAIM OPERATIONS
// ============================================================

export async function getClaims(): Promise<{
  claims: Claim[];
  count: number;
}> {
  return request("/claims");
}

export async function getClaim(
  id: string,
): Promise<{ claim: Claim }> {
  return request(`/claims/${id}`);
}

export async function updateClaim(
  id: string,
  updates: {
    requestedRemedy: string;
    notes: string;
    assigneeName: string | null;
  },
): Promise<{ claim: Claim }> {
  return request(`/claims/${id}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

export async function changeClaimStatus(
  id: string,
  status: ClaimStatus,
): Promise<{ claim: Claim }> {
  return request(`/claims/${id}/status`, {
    method: "POST",
    body: JSON.stringify({ status }),
  });
}

// ============================================================
// SUPPLIER COMMUNICATION DOCUMENT OPERATIONS
// ============================================================

export async function updateClaimDocument(
  claimId: string,
  updates: ClaimDocumentUpdate,
): Promise<{
  success: boolean;
  document: {
    documentId: string;
    currentVersionNumber: number;
    version: ClaimDocumentVersion;
  };
}> {
  return request(`/claims/${claimId}/document`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}
