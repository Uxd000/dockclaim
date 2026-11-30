import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma.js";

function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} is not configured`);
  }

  return value;
}

async function main() {
  const adminEmail = requiredEnv("SEED_ADMIN_EMAIL").toLowerCase();
  const adminPassword = requiredEnv("SEED_ADMIN_PASSWORD");

  const rahulEmail = requiredEnv("SEED_RAHUL_EMAIL").toLowerCase();
  const rahulPassword = requiredEnv("SEED_RAHUL_PASSWORD");

  if (adminPassword.length < 12 || rahulPassword.length < 12) {
    throw new Error("Seed passwords must contain at least 12 characters");
  }

  const [adminHash, rahulHash] = await Promise.all([
    bcrypt.hash(adminPassword, 12),
    bcrypt.hash(rahulPassword, 12),
  ]);

  // Create the demo organization.
  const organization = await prisma.organization.upsert({
    where: { slug: "dockclaim-demo" },
    update: {
      name: "DockClaim Demo Organization",
    },
    create: {
      name: "DockClaim Demo Organization",
      slug: "dockclaim-demo",
    },
  });

  // Create or update the administrator.
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: "DockClaim Admin",
      organizationId: organization.id,
      role: "ADMIN",
      isActive: true,
    },
    create: {
      name: "DockClaim Admin",
      email: adminEmail,
      passwordHash: adminHash,
      organizationId: organization.id,
      role: "ADMIN",
    },
  });

  // Create or update Rahul as an assignable user.
  const rahul = await prisma.user.upsert({
    where: { email: rahulEmail },
    update: {
      name: "Rahul",
      organizationId: organization.id,
      role: "USER",
      isActive: true,
    },
    create: {
      name: "Rahul",
      email: rahulEmail,
      passwordHash: rahulHash,
      organizationId: organization.id,
      role: "USER",
    },
  });

  // Create or update the demo supplier.
  const supplier = await prisma.supplier.upsert({
    where: {
      organizationId_normalizedName: {
        organizationId: organization.id,
        normalizedName: "abc components",
      },
    },
    update: {
      name: "ABC Components",
      status: "ACTIVE",
    },
    create: {
      organizationId: organization.id,
      name: "ABC Components",
      normalizedName: "abc components",
      status: "ACTIVE",
    },
  });

  console.log("\nDockClaim database seeded successfully.");
  console.log("----------------------------------------");
  console.log(`Organization: ${organization.name}`);
  console.log(`Admin:        ${admin.email}`);
  console.log(`Assignee:     ${rahul.name} (${rahul.email})`);
  console.log(`Supplier:     ${supplier.name}`);
  console.log("----------------------------------------");
}

main()
  .catch((error: unknown) => {
    console.error("Database seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });