/// <reference types="astro/client" />

interface ImportMetaEnv {
	readonly SITE_GATE_PASSWORD?: string;
	/** Neon Postgres, pooled (the site) and direct (migrations). Set by Vercel's Neon integration. */
	readonly DATABASE_URL?: string;
	readonly DATABASE_URL_UNPOOLED?: string;
	/** Code for the /admin page (guest list, RSVPs, asoebi / groomsmen) */
	readonly ADMIN_CODE?: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}
