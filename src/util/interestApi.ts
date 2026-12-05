import type { APIRoute } from "astro";
import { event } from "@/config/event";
import { isDbConfigured } from "@/lib/db";
import { resolveInvitee, type InterestListKind } from "@/util/inviteList";
import {
	INTEREST_FIELD,
	INTEREST_HONEYPOT_FIELD,
	parseInterestFormData,
	validateInterestForm,
} from "@/util/interestForm";
import { normalizePhoneField } from "@/util/phoneNumber";
import { findSignup, saveSignup, signupListFor } from "@/util/signups";
import { interestMessage, sendTelegram } from "@/util/notify";

const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

/**
 * POST handler for an "I'm interested" form. Only guests whose code (the `c`
 * of their personal link) is ticked for this page can submit.
 */
export const createInterestHandler =
	(opts: { list: InterestListKind }): APIRoute =>
	async ({ request }) => {
		const list = signupListFor(opts.list);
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
		if (String(formData.get(INTEREST_HONEYPOT_FIELD) ?? "").trim()) {
			return json({ ok: true });
		}

		const invitee = await resolveInvitee(opts.list, String(formData.get("c") ?? ""));
		if (!invitee) {
			return json(
				{ ok: false, kind: "not_invited", message: "This personal link isn't recognised." },
				403,
			);
		}

		const phoneError = normalizePhoneField(
			formData,
			INTEREST_FIELD.whatsapp,
			"Enter a valid WhatsApp number.",
		);
		const validation = validateInterestForm(parseInterestFormData(formData));
		if (phoneError || !validation.ok) {
			const fieldErrors = validation.ok ? {} : validation.fieldErrors;
			if (phoneError) fieldErrors[INTEREST_FIELD.whatsapp] = phoneError;
			return json({ ok: false, kind: "validation", fieldErrors }, 400);
		}

		// One registration per personal link; changes go through the couple.
		if (await findSignup(list, invitee.code).catch(() => null)) {
			return json(
				{
					ok: false,
					kind: "duplicate",
					message: `You've already registered your interest. To change anything, message us on WhatsApp: ${event.contactWhatsApp}.`,
				},
				409,
			);
		}

		try {
			await saveSignup(list, invitee, validation.values);
		} catch (err) {
			// Two taps at once: the second hits the one-per-link rule in the database.
			if ((err as { code?: string }).code === "P2002") {
				return json({ ok: false, kind: "duplicate", message: "You've already registered your interest." }, 409);
			}
			console.error("[signup] save failed:", err);
			return json(
				{
					ok: false,
					kind: "upstream",
					message: "Could not save your details. Please try again in a moment.",
				},
				502,
			);
		}

		await sendTelegram(interestMessage(opts.list, validation.values));
		return json({ ok: true });
	};
