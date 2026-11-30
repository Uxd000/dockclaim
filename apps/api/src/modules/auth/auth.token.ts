import { SignJWT, jwtVerify } from "jose";

const JWT_ISSUER = "dockclaim-api";
const JWT_AUDIENCE = "dockclaim-client";

const TOKEN_EXPIRY = "2h";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;

  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("JWT_SECRET must contain at least 32 bytes");
  }

  return new TextEncoder().encode(secret);
}

type TokenUser = {
  id: string;
  organizationId: string;
};

async function verifyTokenPayload(token: string) {
  const { payload } = await jwtVerify(token, getJwtSecret(), {
    algorithms: ["HS256"],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  return payload;
}

export async function createAccessToken(user: TokenUser) {
  return new SignJWT({
    organizationId: user.organizationId,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(user.id)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(TOKEN_EXPIRY)
    .sign(getJwtSecret());
}

export async function verifyAccessToken(token: string) {
  const payload = await verifyTokenPayload(token);

  if (
    typeof payload.sub !== "string" ||
    typeof payload.organizationId !== "string"
  ) {
    return null;
  }

  return {
    userId: payload.sub,
    organizationId: payload.organizationId,
  };
}

export async function verifyAccessTokenWithExpiry(token: string) {
  const payload = await verifyTokenPayload(token);

  if (
    typeof payload.sub !== "string" ||
    typeof payload.organizationId !== "string" ||
    typeof payload.exp !== "number"
  ) {
    return null;
  }

  return {
    userId: payload.sub,
    organizationId: payload.organizationId,
    expiresAt: payload.exp,
  };
}