/**
 * The guest list (the Guest table in Neon) and personal-link lookup for the home page
 * invitation, /asoebi and /join. Links look like `/?n=ada&c=K7Q2M9`: the code grants access,
 * the first name is only there to make the link personal.
 */
import { db, isDbConfigured } from "@/lib/db";
import { newGuestCode, normalizeCode } from "@/util/guestCode";

export { normalizeCode };

/** The sign-up pages, each open to the guests ticked for it. */
export type InterestListKind = "join" | "asoebi";

/** guest: anyone on the list (the home page invitation). */
export type InviteListKind = "guest" | InterestListKind;

export type Guest = {
	id: string;
	code: string;
	name: string;
	category: string;
	source: string;
	plusOne: number;
	asoebi: boolean;
	groomsmen: boolean;
	createdAt: Date;
};

/**
 * Who a personal link belongs to. id and plusOne are null only when there's no database to
 * look in (local development without DATABASE_URL): the link is then trusted as it stands.
 */
export type Invitee = { id: string | null; code: string; name: string; plusOne: number | null };

const titleCase = (s: string): string => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

const isFor = (guest: Guest, kind: InviteListKind): boolean =>
	kind === "guest" || (kind === "asoebi" ? guest.asoebi : guest.groomsmen);

/** The guest with this code, or null when there's none or the database can't be reached. */
export const findGuestByCode = async (rawCode: string | null | undefined): Promise<Guest | null> => {
	const code = normalizeCode(rawCode);
	if (!code || !isDbConfigured()) return null;
	try {
		return await db().guest.findUnique({ where: { code } });
	} catch (err) {
		console.error("[guests] lookup failed:", err);
		return null;
	}
};

/**
 * Strict check used by the password gate: true only when the code is on the guest list and
 * ticked for this page. Unlike resolveInvitee, it never trusts a link it can't check.
 */
export const isValidInviteCode = async (
	kind: InviteListKind,
	rawCode: string | null | undefined,
): Promise<boolean> => {
	const guest = await findGuestByCode(rawCode);
	return guest !== null && isFor(guest, kind);
};

/**
 * The guest a personal link belongs to, or null when the code isn't on the list or isn't
 * ticked for this page. Without a database (local development) the link is trusted and the
 * first name from it is shown; nothing can be saved then anyway.
 */
export const resolveInvitee = async (
	kind: InviteListKind,
	rawCode: string | null | undefined,
	linkName?: string | null,
): Promise<Invitee | null> => {
	const code = normalizeCode(rawCode);
	if (!code) return null;

	if (!isDbConfigured()) {
		const name = titleCase((linkName ?? "").replace(/[-_]+/g, " ").trim());
		return { id: null, code, name: name || "there", plusOne: null };
	}

	const guest = await findGuestByCode(code);
	return guest && isFor(guest, kind)
		? { id: guest.id, code: guest.code, name: guest.name, plusOne: guest.plusOne }
		: null;
};

/** Everyone on the list, newest first. */
export const listGuests = async (): Promise<Guest[]> =>
	db().guest.findMany({ orderBy: { createdAt: "desc" } });

export type GuestFields = {
	name: string;
	category: string;
	plusOne: number;
	asoebi: boolean;
	groomsmen: boolean;
};

/** Adds someone to the list with a fresh code. */
export const addGuest = async (fields: GuestFields): Promise<Guest> => {
	// Codes are random; on the rare clash with an existing one, draw again.
	for (let attempt = 0; ; attempt++) {
		try {
			return await db().guest.create({ data: { ...fields, code: newGuestCode() } });
		} catch (err) {
			const clash = (err as { code?: string }).code === "P2002";
			if (!clash || attempt >= 4) throw err;
		}
	}
};

/** Changes someone's details. Their code (and so their links) stays the same. */
export const updateGuest = (id: string, fields: GuestFields): Promise<Guest> =>
	db().guest.update({ where: { id }, data: fields });

/** Takes someone off the list. Their RSVP and sign-ups are kept, without the link to them. */
export const deleteGuest = async (id: string): Promise<void> => {
	await db().guest.delete({ where: { id } });
};
