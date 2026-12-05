import type { APIRoute } from "astro";
import { event } from "@/config/event";
import { isRsvpOpen } from "@/data/schedule";
import { isDbConfigured } from "@/lib/db";
import { resolveInvitee } from "@/util/inviteList";
import { normalizePhoneField } from "@/util/phoneNumber";
import {
	buildRsvpRecord,
	parseRsvpFormData,
	RSVP_FIELD,
	RSVP_HONEYPOT_FIELD,
	RSVP_MAX_LEN,
	validateRsvpForm,
} from "@/util/rsvpForm";
import { saveRsvp, type RsvpReply } from "@/util/rsvpStore";
import { rsvpMessage, sendTelegram } from "@/util/notify";

export const prerender = false;

const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

/**
 * A reply to the invitation, sent from the RSVP chapter of a guest's personal link. The link's
 * code (`c`) says who is replying, so only invited guests can RSVP, and replying again changes
 * the earlier reply, until the RSVP deadline. `attending=no` declines; only the name and an optional message are kept.
 */
export const POST: APIRoute = async ({ request }) => {
	if (!isRsvpOpen(new Date())) {
		return json(
			{
				ok: false,
				kind: "closed",
				message: `RSVPs closed on ${event.rsvpDeadline.label}.`,
			},
			403,
		);
	}
	if (!isDbConfigured()) {
		return json({ ok: false, kind: "not_configured" }, 503);
	}

	let formData: FormData;
	try {
		formData = await request.formData();
	} catch {
		return json({ ok: false, kind: "invalid_body", message: "Invalid form data." }, 400);
	}

	// Honeypot: bots fill the hidden field. Pretend success and drop the submission.
	if (String(formData.get(RSVP_HONEYPOT_FIELD) ?? "").trim()) {
		return json({ ok: true });
	}

	const invitee = await resolveInvitee("guest", String(formData.get("c") ?? ""));
	if (!invitee?.id) {
		return json(
			{ ok: false, kind: "not_invited", message: "This invitation link isn't recognised." },
			403,
		);
	}

	let reply: RsvpReply;
	if (String(formData.get("attending") ?? "") === "no") {
		const name = String(formData.get(RSVP_FIELD.fullName) ?? "").replace(/\s+/g, " ").trim();
		const message = String(formData.get(RSVP_FIELD.messageCouple) ?? "").trim();
		reply = {
			attending: false,
			name: (name || invitee.name).slice(0, RSVP_MAX_LEN.full_name),
			message: message ? message.slice(0, RSVP_MAX_LEN.message_couple) : null,
		};
	} else {
		// Only guests allowed a plus one can bring one.
		if (!invitee.plusOne) formData.delete(RSVP_FIELD.hasPlusOne);
		const phoneError = normalizePhoneField(formData, RSVP_FIELD.phone, "Enter a valid phone number.");
		const validation = validateRsvpForm(parseRsvpFormData(formData));
		if (phoneError || !validation.ok) {
			const fieldErrors = validation.ok ? {} : validation.fieldErrors;
			if (phoneError) fieldErrors[RSVP_FIELD.phone] = phoneError;
			return json({ ok: false, kind: "validation", fieldErrors }, 400);
		}
		reply = { attending: true, record: buildRsvpRecord(validation.values) };
	}

	let changed: boolean;
	try {
		({ changed } = await saveRsvp(invitee.id, reply));
	} catch (err) {
		console.error("[rsvp] save failed:", err);
		return json(
			{
				ok: false,
				kind: "upstream",
				message: "Could not save your RSVP. Please try again in a moment.",
			},
			502,
		);
	}

	await sendTelegram(rsvpMessage(reply, { changed, invitedAs: invitee.name }));
	return json({ ok: true });
};

export const ALL: APIRoute = () =>
	json({ ok: false, message: "Method not allowed." }, 405);
