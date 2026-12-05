import type { APIRoute } from "astro";
import { isAdmin } from "@/util/adminAuth";
import { listGuests } from "@/util/inviteList";
import { inviteLink } from "@/util/inviteLinks";
import { countryLabel, listRsvps, type Rsvp } from "@/util/rsvpStore";
import { sanitizeSheetCell } from "@/util/sheetCell";

export const prerender = false;

const HEADERS = [
	"Name", "Code", "Category", "Plus Ones", "Asoebi", "Groomsmen", "Invitation Link",
	"Reply", "Name On Reply", "Plus One Name", "Phone", "Email", "From",
	"Traditional", "White Wedding", "Arrival", "Departure", "Notes", "Message", "Replied At",
];

const yesNo = (b: boolean): string => (b ? "Yes" : "No");

const replyCells = (r: Rsvp | undefined): string[] =>
	!r
		? ["No reply yet", ...Array(HEADERS.length - 8).fill("")]
		: [
				r.attending ? "Coming" : "Can't come",
				r.name,
				r.plusOneName ?? "",
				r.phone ?? "",
				r.email ?? "",
				countryLabel(r),
				r.attending ? yesNo(r.traditional) : "",
				r.attending ? yesNo(r.white) : "",
				r.arrival ?? "",
				r.departure ?? "",
				r.notes ?? "",
				r.message ?? "",
				r.updatedAt.toISOString(),
			];

/** RFC 4180 quoting, with formula-looking cells made safe for spreadsheet apps. */
const csvCell = (value: string): string => {
	const safe = sanitizeSheetCell(value);
	return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/**
 * Admin: the guest list with each guest's reply, as a CSV for Excel or Google Sheets. Replies
 * with no guest (sent before personal links, or from a guest since removed) come last.
 */
export const GET: APIRoute = async ({ cookies, url }) => {
	if (!isAdmin(cookies)) return new Response("Sign in at /admin first.", { status: 401 });

	let guests, rsvps;
	try {
		[guests, rsvps] = await Promise.all([listGuests(), listRsvps()]);
	} catch (err) {
		console.error("[admin] export failed:", err);
		return new Response("Couldn't read the database. Try again.", { status: 502 });
	}

	const byGuest = new Map(rsvps.filter((r) => r.guestId).map((r) => [r.guestId!, r]));
	const rows = [
		HEADERS,
		...[...guests].reverse().map((g) => [
			g.name,
			g.code,
			g.category,
			String(g.plusOne),
			yesNo(g.asoebi),
			yesNo(g.groomsmen),
			inviteLink(url.origin, "invite", g.name, g.code),
			...replyCells(byGuest.get(g.id)),
		]),
		...rsvps
			.filter((r) => !r.guestId)
			.map((r) => [r.name, "", "", "", "", "", "", ...replyCells(r)]),
	];
	const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
	const day = new Date().toISOString().slice(0, 10);

	return new Response(`﻿${csv}\r\n`, {
		headers: {
			"Content-Type": "text/csv; charset=utf-8",
			"Content-Disposition": `attachment; filename="guests-${day}.csv"`,
			"Cache-Control": "no-store",
		},
	});
};
