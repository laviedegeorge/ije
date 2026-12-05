import type { APIRoute } from "astro";
import { isAdmin } from "@/util/adminAuth";
import { addGuest, deleteGuest, updateGuest } from "@/util/inviteList";
import { validateNewInvitee } from "@/util/inviteLinks";

export const prerender = false;

const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

const readBody = async (request: Request): Promise<Record<string, unknown> | null> => {
	try {
		const body = await request.json();
		return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
	} catch {
		return null;
	}
};

/** Prisma's "no such row" error: someone else removed them first. */
const isMissing = (err: unknown): boolean => (err as { code?: string }).code === "P2025";

/** Admin: add someone to the guest list; returns their code for their links. */
export const POST: APIRoute = async ({ request, cookies }) => {
	if (!isAdmin(cookies)) return json({ ok: false, kind: "unauthorized" }, 401);
	const body = await readBody(request);
	if (!body) return json({ ok: false, kind: "invalid_body" }, 400);

	const checked = validateNewInvitee(body);
	if (!checked.ok) return json({ ok: false, kind: "validation", message: checked.message }, 400);

	try {
		const guest = await addGuest(checked.value);
		return json({ ok: true, id: guest.id, code: guest.code, name: guest.name });
	} catch (err) {
		console.error("[admin] add guest failed:", err);
		return json({ ok: false, kind: "upstream", message: "Couldn't add them. Try again." }, 502);
	}
};

/** Admin: change someone's details. Their code and links stay the same. */
export const PATCH: APIRoute = async ({ request, cookies }) => {
	if (!isAdmin(cookies)) return json({ ok: false, kind: "unauthorized" }, 401);
	const body = await readBody(request);
	const id = String(body?.id ?? "");
	if (!body || !id) return json({ ok: false, kind: "invalid_body" }, 400);

	const checked = validateNewInvitee(body);
	if (!checked.ok) return json({ ok: false, kind: "validation", message: checked.message }, 400);

	try {
		const guest = await updateGuest(id, checked.value);
		return json({ ok: true, id: guest.id, code: guest.code, name: guest.name });
	} catch (err) {
		if (isMissing(err)) return json({ ok: false, kind: "not_found", message: "They're no longer on the list. Reload the page." }, 404);
		console.error("[admin] update guest failed:", err);
		return json({ ok: false, kind: "upstream", message: "Couldn't save the changes. Try again." }, 502);
	}
};

/** Admin: take someone off the list. Their links stop working; their RSVP is kept. */
export const DELETE: APIRoute = async ({ request, cookies }) => {
	if (!isAdmin(cookies)) return json({ ok: false, kind: "unauthorized" }, 401);
	const body = await readBody(request);
	const id = String(body?.id ?? "");
	if (!id) return json({ ok: false, kind: "invalid_body" }, 400);

	try {
		await deleteGuest(id);
	} catch (err) {
		if (!isMissing(err)) {
			console.error("[admin] delete guest failed:", err);
			return json({ ok: false, kind: "upstream", message: "Couldn't remove them. Try again." }, 502);
		}
	}
	return json({ ok: true });
};
