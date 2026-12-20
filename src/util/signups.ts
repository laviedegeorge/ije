/**
 * Asoebi (/asoebi) and groomsmen (/join) sign-ups in the Signup table: one per guest per list.
 * The couple confirms or declines each from /admin; confirming marks the guest on the list.
 */
import type { SignupList, SignupStatus } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { INTEREST_EVENT_LABELS, type InterestValues } from "@/util/interestForm";
import type { InterestListKind } from "@/util/inviteList";

export type { SignupList };
export type ResponseStatus = SignupStatus;
export const RESPONSE_STATUSES: readonly ResponseStatus[] = ["Pending", "Confirmed", "Declined"];

/** /join's list is the groomsmen list. */
export const signupListFor = (kind: InterestListKind): SignupList => (kind === "join" ? "groomsmen" : "asoebi");

/** Where a confirmed sign-up shows on the guest's Source. */
const SOURCE_LABELS: Record<SignupList, string> = { asoebi: "Asoebi", groomsmen: "Groomsmen" };

export type InterestResponse = {
	id: string;
	/** ISO time of the sign-up. */
	submittedAt: string;
	code: string;
	name: string;
	email: string;
	whatsapp: string;
	events: string;
	status: ResponseStatus;
};

const toResponse = (s: {
	id: string;
	createdAt: Date;
	code: string;
	name: string;
	email: string;
	whatsapp: string;
	events: string;
	status: SignupStatus;
}): InterestResponse => ({
	id: s.id,
	submittedAt: s.createdAt.toISOString(),
	code: s.code,
	name: s.name,
	email: s.email,
	whatsapp: s.whatsapp,
	events: s.events,
	status: s.status,
});

export const saveSignup = async (
	list: SignupList,
	guest: { id: string | null; code: string },
	values: InterestValues,
): Promise<void> => {
	await db().signup.create({
		data: {
			list,
			guestId: guest.id,
			code: guest.code,
			name: values.full_name,
			email: values.email,
			whatsapp: values.whatsapp,
			events: INTEREST_EVENT_LABELS[values.events],
		},
	});
};

/** This guest's sign-up on a list, if any. */
export const findSignup = async (list: SignupList, code: string): Promise<InterestResponse | null> => {
	const row = await db().signup.findUnique({ where: { list_code: { list, code } } });
	return row && toResponse(row);
};

/** Every sign-up on a list, newest first. */
export const listSignups = async (list: SignupList): Promise<InterestResponse[]> =>
	(await db().signup.findMany({ where: { list }, orderBy: { createdAt: "desc" } })).map(toResponse);

/**
 * The reply a confirmed groomsman counts as: coming, to the events they chose on /join, with the
 * WhatsApp number and email from their sign-up.
 */
export const rsvpFromSignup = (
	signup: { events: string; whatsapp: string; email: string },
	guestName: string,
) => ({
	name: guestName,
	attending: true,
	phone: signup.whatsapp || null,
	email: signup.email || null,
	traditional: signup.events === INTEREST_EVENT_LABELS.traditional || signup.events === INTEREST_EVENT_LABELS.both,
	white: signup.events === INTEREST_EVENT_LABELS.white || signup.events === INTEREST_EVENT_LABELS.both,
	relationship: "Groomsman",
});

/**
 * Sets a sign-up's status. Confirming adds the list to the guest's Source and gives them at
 * least one plus one. A confirmed groomsman who hasn't replied is also recorded as coming.
 */
export const setSignupStatus = async (id: string, status: ResponseStatus): Promise<boolean> => {
	return db().$transaction(async (tx) => {
		const signup = await tx.signup.findUnique({ where: { id }, include: { guest: true } });
		if (!signup) return false;
		await tx.signup.update({ where: { id }, data: { status } });

		const guest = signup.guest;
		if (status === "Confirmed" && guest) {
			const label = SOURCE_LABELS[signup.list];
			const sources = guest.source
				.split(",")
				.map((s) => s.trim())
				.filter((s) => s && s !== "Direct");
			if (!sources.includes(label)) sources.push(label);
			await tx.guest.update({
				where: { id: guest.id },
				data: { source: sources.join(", "), plusOne: Math.max(guest.plusOne, 1) },
			});
			if (signup.list === "groomsmen" && !(await tx.rsvp.findUnique({ where: { guestId: guest.id } }))) {
				await tx.rsvp.create({ data: { guestId: guest.id, ...rsvpFromSignup(signup, guest.name) } });
			}
		}
		return true;
	});
};
