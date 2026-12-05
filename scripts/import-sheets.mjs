#!/usr/bin/env node
/**
 * One-off copy of the old Google Sheet (Guests, RSVPs, Asoebi, Groomsmen tabs) into the Neon
 * database, through the sheet's Apps Script web app as the site used to read it.
 *
 *   pnpm db:import-sheets --dry-run   # read the sheet and say what would be copied
 *   pnpm db:import-sheets             # copy it
 *
 * Needs APPS_SCRIPT_URL, APPS_SCRIPT_SECRET and DATABASE_URL (or DATABASE_URL_UNPOOLED), from the
 * shell, .env.local or .env. Safe to run again: guests already in the database (same code),
 * sign-ups already there (same list and code) and RSVPs already there (same name and time) are
 * skipped. Guests without a code get a new one, so check their links on /admin afterwards.
 */
import { randomUUID, getRandomValues } from "node:crypto";
import { config } from "dotenv";
import pg from "pg";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const dryRun = process.argv.includes("--dry-run");
const scriptUrl = (process.env.APPS_SCRIPT_URL ?? "").trim();
const scriptSecret = (process.env.APPS_SCRIPT_SECRET ?? "").trim();
const databaseUrl = (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "").trim();

if (!scriptUrl || !scriptSecret) fail("Set APPS_SCRIPT_URL and APPS_SCRIPT_SECRET (the old sheet settings).");
if (!databaseUrl && !dryRun) fail("Set DATABASE_URL (run `vercel env pull .env.local` after adding Neon).");

function fail(message) {
	console.error(message);
	process.exit(1);
}

/** A tab's values as text, header row first. Empty when the tab doesn't exist. */
async function readTab(sheet) {
	const response = await fetch(scriptUrl, {
		method: "POST",
		headers: { "Content-Type": "text/plain;charset=utf-8" },
		body: JSON.stringify({ secret: scriptSecret, action: "read", sheet }),
	});
	const body = await response.json().catch(() => null);
	if (body?.ok !== true) {
		if (body?.error === "no_such_tab") return [];
		fail(`Couldn't read the ${sheet} tab: ${body?.error ?? `HTTP ${response.status}`}`);
	}
	return body.values.map((row) => row.map((cell) => String(cell ?? "").trim()));
}

/** Rows as objects keyed by lower-case header. */
function records(values) {
	const [header = [], ...rows] = values;
	const keys = header.map((h) => h.toLowerCase());
	return rows.map((row) => Object.fromEntries(keys.map((k, i) => [k, row[i] ?? ""])));
}

const TRUTHY = new Set(["true", "yes", "y", "x", "✓", "✔", "1"]);
const isYes = (cell) => TRUTHY.has(String(cell ?? "").toLowerCase());
const normalizeCode = (s) => String(s ?? "").replace(/[^a-z0-9]/gi, "").toUpperCase();
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newCode = () => [...getRandomValues(new Uint8Array(6))].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
const CATEGORIES = new Set(["Friends of groom", "Friends of bride", "Family of groom", "Family of bride", "Work colleagues", "Others"]);
const when = (iso) => {
	const d = new Date(iso);
	return Number.isNaN(d.getTime()) ? new Date() : d;
};
const orNull = (s) => (s ? s : null);

const COUNTRIES = { nigeria: "nigeria", "united kingdom": "uk", "united states": "usa" };
/** "Nigeria" → nigeria; "Other (Ghana)" → other + Ghana. */
function country(label, other) {
	const known = COUNTRIES[label.toLowerCase()];
	if (known) return { country: known, otherCountry: null };
	if (!label) return { country: null, otherCountry: null };
	const inBrackets = label.match(/\(([^)]+)\)/)?.[1];
	return { country: "other", otherCountry: orNull(other || inBrackets || "") };
}

const [guestTab, rsvpTab, asoebiTab, groomsmenTab] = await Promise.all(
	["Guests", "RSVPs", "Asoebi", "Groomsmen"].map(readTab),
);

// --- guests ---
const usedCodes = new Set();
const guests = [];
for (const g of records(guestTab)) {
	if (!g.name) continue;
	let code = normalizeCode(g.code);
	while (!code || usedCodes.has(code)) code = newCode();
	usedCodes.add(code);
	guests.push({
		code,
		hadCode: Boolean(normalizeCode(g.code)),
		name: g.name.replace(/\s+/g, " "),
		category: CATEGORIES.has(g.category) ? g.category : "Others",
		source: g.source,
		plusOne: Math.max(0, Number.parseInt(g["plus one"], 10) || 0),
		asoebi: isYes(g.asoebi),
		groomsmen: isYes(g.groomsmen),
	});
}

// --- RSVPs: one sheet row per person; a plus one's row joins the person who RSVPed ---
const rsvpRows = records(rsvpTab).filter((r) => r["full name"]);
const rsvps = rsvpRows
	.filter((r) => r["guest role"] !== "Plus one")
	.map((r) => {
		const plusOne = rsvpRows.find(
			(p) => p["guest role"] === "Plus one" && p["primary guest"] === r["full name"] && p["submitted at"] === r["submitted at"],
		);
		return {
			name: r["full name"],
			phone: orNull(r.phone),
			email: orNull(r.email),
			...country(r.country, r["other country"]),
			traditional: r["traditional event"] === "Yes",
			white: r["white wedding"] === "Yes",
			plusOneName: orNull(plusOne?.["full name"] ?? ""),
			arrival: orNull(r["expected arrival"]),
			departure: orNull(r["expected departure"]),
			notes: orNull(r["guest notes"]),
			relationship: orNull(r.relationship),
			message: orNull(r["message for couple"]),
			createdAt: when(r["submitted at"]),
		};
	});

// --- sign-ups ---
const signups = [
	...records(asoebiTab).map((r) => ({ ...r, list: "asoebi" })),
	...records(groomsmenTab).map((r) => ({ ...r, list: "groomsmen" })),
]
	.filter((r) => r.code && r.name)
	.map((r) => ({
		list: r.list,
		code: normalizeCode(r.code),
		name: r.name,
		email: r.email ?? "",
		whatsapp: r.whatsapp ?? "",
		events: r.events ?? "",
		status: ["Pending", "Confirmed", "Declined"].includes(r.status) ? r.status : "Pending",
		createdAt: when(r["submitted at"]),
	}));

console.log(`Sheet: ${guests.length} guests (${guests.filter((g) => !g.hadCode).length} without a code yet), ${rsvps.length} RSVPs, ${signups.length} asoebi / groomsmen sign-ups.`);
if (dryRun) {
	console.log("Dry run: nothing written.");
	process.exit(0);
}

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
const counts = { guests: 0, rsvps: 0, linked: 0, signups: 0 };
try {
	await client.query("BEGIN");

	for (const g of guests) {
		const { rowCount } = await client.query(
			`INSERT INTO "Guest" ("id", "code", "name", "category", "source", "plusOne", "asoebi", "groomsmen", "updatedAt")
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now()) ON CONFLICT ("code") DO NOTHING`,
			[randomUUID(), g.code, g.name, g.category, g.source, g.plusOne, g.asoebi, g.groomsmen],
		);
		counts.guests += rowCount;
	}

	// An old RSVP belongs to a guest when exactly one guest has that name and hasn't replied.
	const { rows: dbGuests } = await client.query(
		`SELECT g."id", g."code", lower(g."name") AS "name" FROM "Guest" g
		 WHERE NOT EXISTS (SELECT 1 FROM "Rsvp" r WHERE r."guestId" = g."id")`,
	);
	const byName = new Map();
	for (const g of dbGuests) byName.set(g.name, byName.has(g.name) ? null : g.id);

	for (const r of rsvps) {
		const { rowCount: exists } = await client.query(
			`SELECT 1 FROM "Rsvp" WHERE "name" = $1 AND "createdAt" = $2`,
			[r.name, r.createdAt],
		);
		if (exists) continue;
		const guestId = byName.get(r.name.toLowerCase()) ?? null;
		if (guestId) byName.set(r.name.toLowerCase(), null);
		await client.query(
			`INSERT INTO "Rsvp" ("id", "guestId", "name", "attending", "phone", "email", "country", "otherCountry",
			   "traditional", "white", "plusOneName", "arrival", "departure", "notes", "relationship", "message", "createdAt", "updatedAt")
			 VALUES ($1, $2, $3, true, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $16)`,
			[randomUUID(), guestId, r.name, r.phone, r.email, r.country, r.otherCountry, r.traditional, r.white,
				r.plusOneName, r.arrival, r.departure, r.notes, r.relationship, r.message, r.createdAt],
		);
		counts.rsvps++;
		if (guestId) counts.linked++;
	}

	const codes = new Map((await client.query(`SELECT "id", "code" FROM "Guest"`)).rows.map((g) => [g.code, g.id]));
	for (const s of signups) {
		const { rowCount } = await client.query(
			`INSERT INTO "Signup" ("id", "list", "guestId", "code", "name", "email", "whatsapp", "events", "status", "createdAt", "updatedAt")
			 VALUES ($1, $2::"SignupList", $3, $4, $5, $6, $7, $8, $9::"SignupStatus", $10, $10) ON CONFLICT ("list", "code") DO NOTHING`,
			[randomUUID(), s.list, codes.get(s.code) ?? null, s.code, s.name, s.email, s.whatsapp, s.events, s.status, s.createdAt],
		);
		counts.signups += rowCount;
	}

	await client.query("COMMIT");
} catch (err) {
	await client.query("ROLLBACK");
	throw err;
} finally {
	await client.end();
}

console.log(
	`Copied ${counts.guests} guests, ${counts.rsvps} RSVPs (${counts.linked} matched to a guest by name) and ${counts.signups} sign-ups. Anything already in the database was skipped.`,
);
