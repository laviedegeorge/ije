// Prisma CLI config. Vercel's `env pull` writes .env.local, so load that first.
// Migrations use the direct (unpooled) Neon connection; the site uses the pooled DATABASE_URL.
import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "" },
});
