import { createHash } from "node:crypto";

import type { OAuthTokenVerifier } from "@modelcontextprotocol/express";
import { OAuthError, OAuthErrorCode } from "@modelcontextprotocol/server";

import { prisma } from "../../lib/prisma.js";
import { verifyAccessTokenWithExpiry } from "../auth/auth.token.js";

const EVALUATOR_TOKEN_PREFIX = "dcmcp_eval_";
const EVALUATOR_ORGANIZATION_SLUG = "dockclaim-demo";

const EVALUATOR_ALLOWED_TOOLS = [
  "create_supplier_claim_draft",
  "list_supplier_claims",
  "get_supplier_claim",
] as const;

function invalidToken(): OAuthError {
  return new OAuthError(
    OAuthErrorCode.InvalidToken,
    "The access token is invalid, expired, or revoked.",
  );
}

function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

async function verifyEvaluatorToken(token: string) {
  const now = new Date();
  const tokenHash = hashToken(token);

  const record = await prisma.mcpEvaluatorToken.findUnique({
    where: { tokenHash },
    include: {
      organization: {
        select: { id: true, slug: true },
      },
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          organizationId: true,
          isActive: true,
        },
      },
    },
  });

  if (
    !record ||
    record.revokedAt !== null ||
    record.expiresAt.getTime() <= now.getTime() ||
    record.organization.slug !== EVALUATOR_ORGANIZATION_SLUG ||
    record.organization.id !== record.organizationId ||
    record.user.id !== record.userId ||
    record.user.organizationId !== record.organizationId ||
    !record.user.isActive ||
    record.user.role !== "ADMIN"
  ) {
    throw invalidToken();
  }

  const allowedTools = record.allowedTools.filter(
    (tool): tool is (typeof EVALUATOR_ALLOWED_TOOLS)[number] =>
      EVALUATOR_ALLOWED_TOOLS.includes(
        tool as (typeof EVALUATOR_ALLOWED_TOOLS)[number],
      ),
  );

  const touched = await prisma.mcpEvaluatorToken.updateMany({
    where: {
      id: record.id,
      revokedAt: null,
      expiresAt: { gt: now },
    },
    data: { lastUsedAt: now },
  });

  if (touched.count !== 1) {
    throw invalidToken();
  }

  return {
    token,
    clientId: `mcp-evaluator:${record.id}`,
    scopes: [],
    expiresAt: Math.floor(record.expiresAt.getTime() / 1000),
    extra: {
      userId: record.user.id,
      organizationId: record.organizationId,
      userName: record.user.name,
      role: record.user.role,
      authType: "MCP_EVALUATOR",
      evaluatorTokenId: record.id,
      allowedTools,
    },
  };
}

export const mcpTokenVerifier: OAuthTokenVerifier = {
  async verifyAccessToken(token) {
    // Dedicated 30-day evaluator token.
    if (token.startsWith(EVALUATOR_TOKEN_PREFIX)) {
      return verifyEvaluatorToken(token);
    }

    // Existing normal JWT authentication remains unchanged.
    const identity = await verifyAccessTokenWithExpiry(token).catch(
      () => null,
    );

    if (!identity) {
      throw invalidToken();
    }

    const user = await prisma.user.findFirst({
      where: {
        id: identity.userId,
        organizationId: identity.organizationId,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        organizationId: true,
      },
    });

    if (!user) {
      throw invalidToken();
    }

    return {
      token,
      clientId: user.id,
      scopes: [],
      expiresAt: identity.expiresAt,
      extra: {
        userId: user.id,
        organizationId: user.organizationId,
        userName: user.name,
        role: user.role,
      },
    };
  },
};