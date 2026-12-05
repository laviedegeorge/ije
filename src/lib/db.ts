/**
 * The Neon Postgres database (through Prisma), which holds the guest list, RSVPs and asoebi /
 * groomsmen sign-ups. The site uses the pooled DATABASE_URL; migrations use DATABASE_URL_UNPOOLED
 * (see prisma.config.ts). Schema: prisma/schema.prisma.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Same lookup as the other server settings: .env in dev, runtime variables on Vercel.
const databaseUrl = (): string =>
	(import.meta.env.DATABASE_URL || process.env.DATABASE_URL || "").trim();

export const isDbConfigured = (): boolean => Boolean(databaseUrl());

// One client per server instance; dev hot reloads would otherwise open a new pool each time.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const createClient = (): PrismaClient => {
	const connectionString = databaseUrl();
	if (!connectionString) throw new Error("DATABASE_URL is not set");
	return new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 3 }) });
};

/** The client, created on first use so pages that never touch the database don't need it. */
export const db = (): PrismaClient => (globalForPrisma.prisma ??= createClient());
