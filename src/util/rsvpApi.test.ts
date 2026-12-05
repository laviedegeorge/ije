import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => (await import("@/test/fakeDb")).fakeDbModule);
vi.mock("@/util/notify", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/util/notify")>()),
	sendTelegram: vi.fn().mockResolvedValue(undefined),
}));

import { fakeDb, seedGuest } from "@/test/fakeDb";
import { sendTelegram } from "@/util/notify";
import { RSVP_FIELD, RSVP_HONEYPOT_FIELD } from "@/util/rsvpForm";
import { listRsvps } from "@/util/rsvpStore";
import { POST } from "@/pages/api/rsvp";

const validForm = (extra: Record<string, string> = {}): FormData => {
	const f = new FormData();
	f.set("c", "ADA111");
	f.set(RSVP_FIELD.fullName, "Ada Okonkwo");
	f.set(RSVP_FIELD.email, "ada@example.com");
	f.set(RSVP_FIELD.phone, "+2348031234567");
	f.set(RSVP_FIELD.countryResidence, "nigeria");
	f.set(RSVP_FIELD.eventTraditional, "yes");
	for (const [k, v] of Object.entries(extra)) f.set(k, v);
	return f;
};

const post = async (form: FormData): Promise<Response> => {
	const request = new Request("https://site.test/api/rsvp", {
		method: "POST",
		body: form,
	});
	return POST({ request } as Parameters<typeof POST>[0]);
};

beforeEach(async () => {
	fakeDb.reset();
	vi.mocked(sendTelegram).mockClear();
	vi.spyOn(console, "error").mockImplementation(() => {});
	await seedGuest({ code: "ADA111", name: "Ada Okonkwo", plusOne: 1 });
	await seedGuest({ code: "CHI222", name: "Chidi Okafor" });
});

describe("POST /api/rsvp", () => {
	it("stops taking replies after the deadline (end of December 14 in Owerri)", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		try {
			vi.setSystemTime(new Date("2026-12-14T22:30:00Z")); // 23:30 on the 14th in Owerri
			expect((await post(validForm())).status).toBe(200);
			vi.setSystemTime(new Date("2026-12-14T23:30:00Z")); // 00:30 on the 15th
			const res = await post(validForm({ attending: "no" }));
			expect(res.status).toBe(403);
			expect(await res.json()).toMatchObject({ ok: false, kind: "closed" });
			expect((await listRsvps())[0]).toMatchObject({ attending: true });
		} finally {
			vi.useRealTimers();
		}
	});

	it("returns 503 when there's no database", async () => {
		fakeDb.configured = false;
		const res = await post(validForm());
		expect(res.status).toBe(503);
		expect(await res.json()).toMatchObject({ ok: false, kind: "not_configured" });
	});

	it("silently accepts and drops honeypot (spam) submissions", async () => {
		const res = await post(validForm({ [RSVP_HONEYPOT_FIELD]: "buy-cheap-stuff" }));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });
		expect(await listRsvps()).toEqual([]);
	});

	it("only takes replies from invited guests", async () => {
		expect((await post(validForm({ c: "NOPE00" }))).status).toBe(403);
		const noCode = validForm();
		noCode.delete("c");
		expect((await post(noCode)).status).toBe(403);
		expect(await listRsvps()).toEqual([]);
	});

	it("returns 400 with field errors for invalid input", async () => {
		const res = await post(validForm({ [RSVP_FIELD.email]: "not-an-email" }));
		expect(res.status).toBe(400);
		const body = await res.json();
		expect(body).toMatchObject({ ok: false, kind: "validation" });
		expect(body.fieldErrors[RSVP_FIELD.email]).toBeDefined();
		expect(await listRsvps()).toEqual([]);
	});

	it("saves a yes against the guest and tells the couple", async () => {
		const res = await post(
			validForm({ [RSVP_FIELD.phone]: "0803 123 4567", [RSVP_FIELD.hasPlusOne]: "yes", [RSVP_FIELD.plusOneName]: "Jordan Lee" }),
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });
		const [reply] = await listRsvps();
		expect(reply).toMatchObject({
			guestId: fakeDb.guest.rows[0].id,
			name: "Ada Okonkwo",
			attending: true,
			phone: "+2348031234567",
			country: "nigeria",
			traditional: true,
			white: false,
			plusOneName: "Jordan Lee",
		});
		expect(sendTelegram).toHaveBeenCalledWith(expect.stringMatching(/^🎉 New RSVP\nAda Okonkwo \(\+1 Jordan Lee\)/));
	});

	it("ignores a plus one from a guest who wasn't given one", async () => {
		await post(validForm({ c: "CHI222", [RSVP_FIELD.hasPlusOne]: "yes", [RSVP_FIELD.plusOneName]: "Someone" }));
		expect((await listRsvps())[0]).toMatchObject({ name: "Ada Okonkwo", plusOneName: null });
	});

	it("saves a no with only the name and message", async () => {
		const no = new FormData();
		no.set("c", "ada111");
		no.set("attending", "no");
		no.set(RSVP_FIELD.messageCouple, "Congratulations!");
		expect((await post(no)).status).toBe(200);
		expect(await listRsvps()).toEqual([
			expect.objectContaining({ name: "Ada Okonkwo", attending: false, phone: null, traditional: false, message: "Congratulations!" }),
		]);
		expect(sendTelegram).toHaveBeenCalledWith("💌 RSVP: can't come\nAda Okonkwo\nMessage: Congratulations!");
	});

	it("changes the earlier reply when the guest replies again", async () => {
		await post(validForm());
		const no = validForm({ attending: "no" });
		expect((await post(no)).status).toBe(200);
		const replies = await listRsvps();
		expect(replies).toHaveLength(1);
		expect(replies[0]).toMatchObject({ attending: false, phone: null });
		expect(sendTelegram).toHaveBeenLastCalledWith(expect.stringMatching(/^✏️ RSVP changed: can't come/));
	});

	it("returns 502 when the database write fails", async () => {
		vi.spyOn(fakeDb.rsvp, "upsert").mockRejectedValueOnce(new Error("down"));
		const res = await post(validForm());
		expect(res.status).toBe(502);
		expect(await res.json()).toMatchObject({ ok: false, kind: "upstream" });
	});
});
