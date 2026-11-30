import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../src/lib/prisma.js";
import "dotenv/config";

const TOKEN_PREFIX = "dcmcp_eval_";
const TOKEN_VALIDITY_MS = 30 * 24 * 60 * 60 * 1000;
const ORGANIZATION_SLUG = "dockclaim-demo";

const ALLOWED_TOOLS = [
  "create_supplier_claim_draft",
  "list_supplier_claims",
  "get_supplier_claim",
];

function requiredEvaluatorEmail(): string {
  const value = process.env.MCP_EVALUATOR_EMAIL;

  if (!value?.trim()) {
    throw new Error(
      "Set MCP_EVALUATOR_EMAIL to the exact seeded demo administrator email.",
    );
  }

  return value.trim().toLowerCase();
}

async function main() {
  const evaluatorEmail = requiredEvaluatorEmail();

  const organization = await prisma.organization.findUnique({
    where: { slug: ORGANIZATION_SLUG },
    select: { id: true, name: true, slug: true },
  });

  if (!organization) {
    throw new Error(`Organization '${ORGANIZATION_SLUG}' was not found.`);
  }

  const user = await prisma.user.findUnique({
    where: { email: evaluatorEmail },
    select: {
      id: true,
      email: true,
      name: true,
      organizationId: true,
      isActive: true,
      role: true,
    },
  });

  if (
    !user ||
    user.organizationId !== organization.id ||
    !user.isActive ||
    user.role !== "ADMIN"
  ) {
    throw new Error(
      "Evaluator account must be an active ADMIN in dockclaim-demo.",
    );
  }

  const token = `${TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;

  const tokenHash = createHash("sha256")
    .update(token, "utf8")
    .digest("hex");

  const now = new Date();
  const expiresAt = new Date(now.getTime() + TOKEN_VALIDITY_MS);

  // Revoke previous credentials and insert the replacement atomically.
  const createdToken = await prisma.$transaction(async (tx) => {
    await tx.mcpEvaluatorToken.updateMany({
      where: {
        organizationId: organization.id,
        userId: user.id,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    return tx.mcpEvaluatorToken.create({
      data: {
        organizationId: organization.id,
        userId: user.id,
        label: "Volopay evaluator (30 days)",
        tokenHash,
        allowedTools: ALLOWED_TOOLS,
        expiresAt,
      },
      select: { id: true },
    });
  });

  // Print the raw token once, locally. Never log it in production.
  console.log("\nDockClaim evaluator MCP token issued.");
  console.log("Copy the token now; it cannot be retrieved later.\n");
  console.log(token);

  console.log(`\nToken record ID: ${createdToken.id}`);
  console.log(`Account: ${user.email}`);
  console.log(`Organization: ${organization.slug}`);
  console.log(`Issued (UTC): ${now.toISOString()}`);
  console.log(`Expires (UTC): ${expiresAt.toISOString()}`);
  console.log("Validity: 30 days");
  console.log(`Allowed tools: ${ALLOWED_TOOLS.join(", ")}\n`);
}

main()
  .catch((error: unknown) => {
    console.error(
      "Evaluator MCP token issuance failed:",
      error instanceof Error ? error.message : "Unexpected error",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });