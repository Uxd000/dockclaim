import { prisma } from "../src/lib/prisma.js";

type DatabaseIdentity = {
  database: string;
  role: string;
};

async function main() {
  const result = await prisma.$queryRaw<DatabaseIdentity[]>`
    SELECT
      current_database() AS database,
      current_user AS role
  `;

  const identity = result[0];

  if (!identity) {
    throw new Error("Database query returned no results");
  }

  console.log("Database connection successful");
  console.log(`Database: ${identity.database}`);
  console.log(`User: ${identity.role}`);
}

main()
  .catch((error: unknown) => {
    console.error("Database connection failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });