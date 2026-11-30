import { getToken } from "../auth/auth";

const API_BASE = "/api";

export type ClaimStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "SUPPLIER_RESPONDED"
  | "RESOLVED"
  | "REJECTED";

export interface Supplier {
  id: string;
  name: string;
}

export interface Assignee {
  id: string;
  name: string;
  email?: string;
}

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
}

interface ApiError {
  error?: {
    code?: string;
    message?: string;
  };
}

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
      errorData.error?.message ?? `Request failed (${response.status})`,
    );
  }

  return data as T;
}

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

export async function getClaims(): Promise<{ claims: Claim[]; count: number }> {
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