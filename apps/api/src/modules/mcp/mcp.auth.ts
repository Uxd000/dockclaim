import type { OAuthTokenVerifier } from "@modelcontextprotocol/express";

import {
  OAuthError,
  OAuthErrorCode,
} from "@modelcontextprotocol/server";

import { prisma } from "../../lib/prisma.js";
import { verifyAccessTokenWithExpiry } from "../auth/auth.token.js";

function invalidToken(): OAuthError {
  return new OAuthError(
    OAuthErrorCode.InvalidToken,
    "The access token is invalid or expired.",
  );
}

export const mcpTokenVerifier: OAuthTokenVerifier = {
  async verifyAccessToken(token) {
    let identity;

    try {
      identity = await verifyAccessTokenWithExpiry(token);
    } catch {
      throw invalidToken();
    }

    if (!identity) {
      throw invalidToken();
    }

    // Re-check that the user is active and belongs to the token's organization.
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