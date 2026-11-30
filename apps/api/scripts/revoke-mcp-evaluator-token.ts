import { prisma } from "../src/lib/prisma.js";
import "dotenv/config";

const ORGANIZATION_SLUG = "dockclaim-demo";

async function main() {
  const value = process.env.MCP_EVALUATOR_EMAIL;

  if (!value?.trim()) {
    throw new Error(
      "Set MCP_EVALUATOR_EMAIL to the exact seeded demo administrator email.",
    );
  }

  const email = value.trim().toLowerCase();

  const organization = await prisma.organization.findUnique({
    where: { slug: ORGANIZATION_SLUG },
    select: { id: true },
  });

  if (!organization) {
    throw new Error(`Organization '${ORGANIZATION_SLUG}' was not found.`);
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, organizationId: true },
  });

  if (!user || user.organizationId !== organization.id) {
    throw new Error("Evaluator account was not found in dockclaim-demo.");
  }

  const result = await prisma.mcpEvaluatorToken.updateMany({
    where: {
      organizationId: organization.id,
      userId: user.id,
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });

  console.log(
    `Revoked ${result.count} evaluator MCP token(s) for ${email}.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(
      "Evaluator MCP token revocation failed:",
      error instanceof Error ? error.message : "Unexpected error",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });