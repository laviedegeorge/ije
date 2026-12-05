/**
 * RSVPs in the Rsvp table. Each guest has at most one: replying again from their personal link
 * changes it. A decline keeps only the name and an optional message.
 */
import type { Rsvp } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { RsvpRecord } from "@/util/rsvpForm";

export type { Rsvp };

export type RsvpReply =
	| { attending: true; record: RsvpRecord }
	| { attending: false; name: string; message: string | null };

const fieldsFor = (reply: RsvpReply) => {
	if (!reply.attending) {
		return {
			name: reply.name,
			attending: false,
			phone: null,
			email: null,
			country: null,
			otherCountry: null,
			traditional: false,
			white: false,
			plusOneName: null,
			arrival: null,
			departure: null,
			notes: null,
			relationship: null,
			message: reply.message,
		};
	}
	const r = reply.record;
	return {
		name: r.full_name,
		attending: true,
		phone: r.phone,
		email: r.email,
		country: r.country_residence,
		otherCountry: r.other_country,
		traditional: r.event_traditional,
		white: r.event_white,
		plusOneName: r.party_size > 1 ? r.plus_one_name : null,
		arrival: r.expected_arrival,
		departure: r.expected_departure,
		notes: r.guest_notes,
		relationship: r.relationship,
		message: r.message_couple,
	};
};

/** Saves a guest's reply, replacing any earlier one. `changed` is true when there was one. */
export const saveRsvp = async (guestId: string, reply: RsvpReply): Promise<{ changed: boolean }> => {
	const data = fieldsFor(reply);
	const before = await db().rsvp.findUnique({ where: { guestId }, select: { id: true } });
	await db().rsvp.upsert({
		where: { guestId },
		create: { guestId, ...data },
		update: data,
	});
	return { changed: before !== null };
};

/** This guest's reply, if they've sent one. */
export const findRsvpForGuest = async (guestId: string): Promise<Rsvp | null> =>
	db().rsvp.findUnique({ where: { guestId } });

/** Every reply, most recently changed first. */
export const listRsvps = async (): Promise<Rsvp[]> => db().rsvp.findMany({ orderBy: { updatedAt: "desc" } });

export const COUNTRY_LABELS: Record<string, string> = {
	nigeria: "Nigeria",
	uk: "United Kingdom",
	usa: "United States",
	other: "Other",
};

/** "Nigeria", or the country they typed when they chose Somewhere else. */
export const countryLabel = (r: Pick<Rsvp, "country" | "otherCountry">): string =>
	r.country === "other" && r.otherCountry ? r.otherCountry : COUNTRY_LABELS[r.country ?? ""] ?? "";
