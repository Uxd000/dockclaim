import bcrypt from "bcryptjs";

import { prisma } from "../../lib/prisma.js";
import { createAccessToken } from "./auth.token.js";

export async function loginUser(
  email: string,
  password: string,
) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      passwordHash: true,
      role: true,
      organizationId: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    return null;
  }

  const passwordMatches = await bcrypt.compare(
    password,
    user.passwordHash,
  );

  if (!passwordMatches) {
    return null;
  }

  const accessToken = await createAccessToken(user);

  return {
    accessToken,
    tokenType: "Bearer",
    expiresIn: 7200,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
    },
  };
}