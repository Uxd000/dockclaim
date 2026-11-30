
import "dotenv/config";
import { defineConfig } from "prisma/config";

const shadowDatabaseUrl = process.env.SHADOW_DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",

  migrations: {
    path: "prisma/migrations",
  },

  datasource: {
    // Prefer the direct Neon connection for Prisma migrations.
    // Fall back to DATABASE_URL for local development.
    url:
      process.env.DIRECT_URL?.trim() ||
      process.env.DATABASE_URL ||
      "",

    ...(shadowDatabaseUrl ? { shadowDatabaseUrl } : {}),
  },
});
