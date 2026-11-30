import type { RequestHandler } from "express";

import { prisma } from "../lib/prisma.js";
import { verifyAccessToken } from "../modules/auth/auth.token.js";

export const requireAuth: RequestHandler = async (
  req,
  res,
  next,
) => {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({
      error: {
        code: "AUTHENTICATION_REQUIRED",
        message: "A valid access token is required.",
      },
    });
    return;
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    res.status(401).json({
      error: {
        code: "INVALID_TOKEN",
        message: "The access token is invalid.",
      },
    });
    return;
  }

  let identity;

  try {
    identity = await verifyAccessToken(token);
  } catch {
    res.status(401).json({
      error: {
        code: "INVALID_TOKEN",
        message: "The access token is invalid or expired.",
      },
    });
    return;
  }

  if (!identity) {
    res.status(401).json({
      error: {
        code: "INVALID_TOKEN",
        message: "The access token is invalid.",
      },
    });
    return;
  }

  // Verify the user still exists and is active.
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
    res.status(401).json({
      error: {
        code: "USER_UNAVAILABLE",
        message: "The user is inactive or no longer available.",
      },
    });
    return;
  }

  req.auth = {
    userId: user.id,
    organizationId: user.organizationId,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  next();
};