import type { AstroCookies } from "astro";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => (await import("@/test/fakeDb")).fakeDbModule);

import { fakeDb, seedGuest } from "@/test/fakeDb";
import { ADMIN_COOKIE, isAdmin, isAdminCodeCorrect } from "@/util/adminAuth";
import { createGateToken } from "@/util/siteGate";
import { listSignups } from "@/util/signups";
import { POST as postStatus } from "@/pages/api/admin/status";
import { DELETE as deleteGuestRoute, PATCH as patchGuest, POST as postGuest } from "@/pages/api/admin/guest";

const cookiesWith = (value?: string) =>
	({ get: (name: string) => (name === ADMIN_COOKIE && value ? { value } : undefined) }) as unknown as AstroCookies;

const adminToken = () => createGateToken("admin-code", Date.now(), { purpose: "admin" });

const callStatus = (body: unknown, cookies: AstroCookies) =>
	postStatus({
		request: new Request("https://site.test/api/admin/status", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		}),
		cookies,
	} as Parameters<typeof postStatus>[0]) as Promise<Response>;

beforeEach(async () => {
	vi.stubEnv("ADMIN_CODE", "admin-code");
	fakeDb.reset();
	vi.spyOn(console, "error").mockImplementation(() => {});
	const ada = await seedGuest({ code: "ADA111", name: "Ada Obi", asoebi: true });
	await fakeDb.signup.create({
		data: { list: "asoebi", guestId: ada.id, code: "ADA111", name: "Ada Obi", whatsapp: "+2348031234567", events: "Both" },
	});
});

afterEach(() => {
	vi.unstubAllEnvs();
});

describe("admin auth", () => {
	it("checks the admin code", () => {
		expect(isAdminCodeCorrect("admin-code")).toBe(true);
		expect(isAdminCodeCorrect(" admin-code ")).toBe(true);
		expect(isAdminCodeCorrect("wrong")).toBe(false);
	});

	it("is off when ADMIN_CODE is empty", () => {
		vi.stubEnv("ADMIN_CODE", "");
		expect(isAdminCodeCorrect("")).toBe(false);
		expect(isAdmin(cookiesWith(adminToken()))).toBe(false);
	});

	it("accepts an admin token but not a site-gate token made with the same code", () => {
		expect(isAdmin(cookiesWith(adminToken()))).toBe(true);
		expect(isAdmin(cookiesWith(createGateToken("admin-code")))).toBe(false);
		expect(isAdmin(cookiesWith())).toBe(false);
	});
});

describe("POST /api/admin/status", () => {
	const signupId = () => fakeDb.signup.rows[0].id;

	it("requires the admin cookie", async () => {
		const res = await callStatus({ id: signupId(), status: "Confirmed" }, cookiesWith());
		expect(res.status).toBe(401);
		expect(fakeDb.signup.rows[0].status).toBe("Pending");
	});

	it("updates the sign-up's status and marks the guest", async () => {
		const res = await callStatus({ id: signupId(), status: "Confirmed" }, cookiesWith(adminToken()));
		expect(res.status).toBe(200);
		expect((await listSignups("asoebi"))[0].status).toBe("Confirmed");
		expect(fakeDb.guest.rows[0]).toMatchObject({ source: "Asoebi", plusOne: 1 });
	});

	it("rejects unknown statuses and missing sign-ups", async () => {
		const token = adminToken();
		expect((await callStatus({ id: signupId(), status: "Maybe" }, cookiesWith(token))).status).toBe(400);
		expect((await callStatus({ status: "Confirmed" }, cookiesWith(token))).status).toBe(400);
		expect((await callStatus({ id: "gone", status: "Confirmed" }, cookiesWith(token))).status).toBe(404);
	});

	it("reports database failures", async () => {
		vi.spyOn(fakeDb, "$transaction").mockRejectedValueOnce(new Error("down"));
		const res = await callStatus({ id: signupId(), status: "Confirmed" }, cookiesWith(adminToken()));
		expect(res.status).toBe(502);
	});
});

describe("/api/admin/guest", () => {
	const invite = { name: "Uche  Obi ", category: "Friends of bride", plusOne: 1, asoebi: false, groomsmen: true };
	const callGuest = (handler: typeof postGuest, method: string, body: unknown, cookies: AstroCookies) =>
		handler({
			request: new Request("https://site.test/api/admin/guest", {
				method,
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(body),
			}),
			cookies,
		} as Parameters<typeof postGuest>[0]) as Promise<Response>;

	it("requires the admin cookie", async () => {
		expect((await callGuest(postGuest, "POST", invite, cookiesWith())).status).toBe(401);
		expect((await callGuest(patchGuest, "PATCH", invite, cookiesWith())).status).toBe(401);
		expect((await callGuest(deleteGuestRoute, "DELETE", { id: "x" }, cookiesWith())).status).toBe(401);
		expect(fakeDb.guest.rows).toHaveLength(1);
	});

	it("adds a guest and returns their new code", async () => {
		const res = await callGuest(postGuest, "POST", invite, cookiesWith(adminToken()));
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body).toMatchObject({ ok: true, name: "Uche Obi", code: expect.stringMatching(/^[A-Z2-9]{6}$/) });
		expect(fakeDb.guest.rows.find((g) => g.code === body.code)).toMatchObject({ category: "Friends of bride", plusOne: 1, groomsmen: true });
	});

	it("adds guests invited to neither asoebi nor groomsmen", async () => {
		const res = await callGuest(postGuest, "POST", { ...invite, groomsmen: false }, cookiesWith(adminToken()));
		expect(res.status).toBe(200);
	});

	it("explains what's missing", async () => {
		const res = await callGuest(postGuest, "POST", { ...invite, category: "" }, cookiesWith(adminToken()));
		expect(res.status).toBe(400);
		expect((await res.json()).message).toBe("Choose a category.");
	});

	it("edits a guest, keeping their code", async () => {
		const ada = fakeDb.guest.rows[0];
		const res = await callGuest(patchGuest, "PATCH", { ...invite, id: ada.id, name: "Ada Obi-Eze" }, cookiesWith(adminToken()));
		expect(res.status).toBe(200);
		expect(fakeDb.guest.rows[0]).toMatchObject({ code: "ADA111", name: "Ada Obi-Eze", groomsmen: true, plusOne: 1 });
		expect((await callGuest(patchGuest, "PATCH", { ...invite, id: "gone" }, cookiesWith(adminToken()))).status).toBe(404);
	});

	it("removes a guest but keeps their sign-up", async () => {
		const res = await callGuest(deleteGuestRoute, "DELETE", { id: fakeDb.guest.rows[0].id }, cookiesWith(adminToken()));
		expect(res.status).toBe(200);
		expect(fakeDb.guest.rows).toHaveLength(0);
		expect(await listSignups("asoebi")).toHaveLength(1);
	});
});
