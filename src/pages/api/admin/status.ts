import type { APIRoute } from "astro";
import { isAdmin } from "@/util/adminAuth";
import { RESPONSE_STATUSES, setSignupStatus, type ResponseStatus } from "@/util/signups";

export const prerender = false;

const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

/** Admin: set an asoebi / groomsmen sign-up's status (Confirming also updates the guest). */
export const POST: APIRoute = async ({ request, cookies }) => {
	if (!isAdmin(cookies)) return json({ ok: false, kind: "unauthorized" }, 401);

	let body: Record<string, unknown>;
	try {
		body = (await request.json()) as Record<string, unknown>;
	} catch {
		return json({ ok: false, kind: "invalid_body" }, 400);
	}

	const id = String(body.id ?? "");
	const status = String(body.status ?? "") as ResponseStatus;
	if (!id || !RESPONSE_STATUSES.includes(status)) {
		return json({ ok: false, kind: "invalid_body" }, 400);
	}

	try {
		const found = await setSignupStatus(id, status);
		if (!found) return json({ ok: false, kind: "not_found", message: "That sign-up is gone. Reload the page." }, 404);
	} catch (err) {
		console.error("[admin] status update failed:", err);
		return json({ ok: false, kind: "upstream", message: "Couldn't save that. Try again." }, 502);
	}
	return json({ ok: true });
};
