import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => (await import("@/test/fakeDb")).fakeDbModule);

import { fakeDb, seedGuest } from "@/test/fakeDb";
import { addGuest, deleteGuest, isValidInviteCode, normalizeCode, resolveInvitee } from "@/util/inviteList";
import {
	INTEREST_FIELD,
	INTEREST_HONEYPOT_FIELD,
	parseInterestFormData,
	validateInterestForm,
} from "@/util/interestForm";
import { listSignups, setSignupStatus } from "@/util/signups";
import { newGuestCode } from "@/util/guestCode";
import { POST as postAsoebi } from "@/pages/api/asoebi";
import { POST as postJoin } from "@/pages/api/join";

const form = (overrides: Record<string, string> = {}): FormData => {
	const f = new FormData();
	const values: Record<string, string> = {
		c: "ADA111",
		[INTEREST_FIELD.fullName]: "Ada Obi",
		[INTEREST_FIELD.email]: "ada@example.com",
		[INTEREST_FIELD.whatsapp]: "0803 123 4567",
		[INTEREST_FIELD.events]: "both",
		...overrides,
	};
	for (const [k, v] of Object.entries(values)) f.set(k, v);
	return f;
};

const call = (handler: typeof postJoin, body: FormData) =>
	handler({
		request: new Request("https://site.test/api", { method: "POST", body }),
	} as Parameters<typeof postJoin>[0]) as Promise<Response>;

beforeEach(async () => {
	fakeDb.reset();
	await seedGuest({ code: "ADA111", name: "Ada Obi", category: "Friends of bride", asoebi: true, groomsmen: true });
	await seedGuest({ code: "CHI222", name: "Chidi Okafor", category: "Family of groom", asoebi: true });
	await seedGuest({ code: "NGO333", name: "Ngozi Eze", category: "Work colleagues", source: "Groomsmen", plusOne: 1, groomsmen: true });
	await seedGuest({ code: "EMEKA4", name: "Emeka Nwosu" });
	vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("guest codes", () => {
	it("are six characters with no look-alikes", () => {
		for (let i = 0; i < 200; i++) expect(newGuestCode()).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
	});

	it("are read case-insensitively from links", () => {
		expect(normalizeCode(" ada-111 ")).toBe("ADA111");
	});
});

describe("resolveInvitee", () => {
	it("finds guests by code, case-insensitively", async () => {
		expect(await resolveInvitee("asoebi", "chi222")).toMatchObject({ code: "CHI222", name: "Chidi Okafor", plusOne: 0 });
	});

	it("only admits guests ticked for that page", async () => {
		expect(await resolveInvitee("join", "CHI222")).toBeNull();
		expect(await resolveInvitee("asoebi", "NGO333")).toBeNull();
		expect(await resolveInvitee("join", "NGO333")).toMatchObject({ code: "NGO333", name: "Ngozi Eze", plusOne: 1 });
	});

	it("ignores the name in the link and returns null for unknown codes", async () => {
		expect(await resolveInvitee("asoebi", "ADA111", "someone-else")).toMatchObject({ name: "Ada Obi" });
		expect(await resolveInvitee("asoebi", "NOPE00", "ada")).toBeNull();
		expect(await resolveInvitee("asoebi", "", "ada")).toBeNull();
	});

	it("lets anyone on the list open the home page invitation", async () => {
		expect(await resolveInvitee("guest", "emeka4", "emeka")).toMatchObject({ code: "EMEKA4", name: "Emeka Nwosu" });
		expect(await resolveInvitee("guest", "NOPE00", "ada")).toBeNull();
	});

	it("trusts the link when there's no database (local development)", async () => {
		fakeDb.configured = false;
		expect(await resolveInvitee("asoebi", "ada111", "ada")).toEqual({ id: null, code: "ADA111", name: "Ada", plusOne: null });
	});

	it("stops admitting a guest once they're removed", async () => {
		const ada = await resolveInvitee("guest", "ADA111");
		await deleteGuest(ada!.id!);
		expect(await resolveInvitee("guest", "ADA111")).toBeNull();
	});
});

describe("isValidInviteCode (password gate bypass)", () => {
	it("accepts a code ticked for the page, case-insensitively", async () => {
		expect(await isValidInviteCode("asoebi", "ada111")).toBe(true);
		expect(await isValidInviteCode("join", "NGO333")).toBe(true);
	});

	it("accepts any guest's code for the home page invitation", async () => {
		expect(await isValidInviteCode("guest", "emeka4")).toBe(true);
		expect(await isValidInviteCode("guest", "NOPE00")).toBe(false);
	});

	it("rejects codes for the other page, unknown codes and missing codes", async () => {
		expect(await isValidInviteCode("join", "CHI222")).toBe(false);
		expect(await isValidInviteCode("asoebi", "NOPE00")).toBe(false);
		expect(await isValidInviteCode("asoebi", null)).toBe(false);
	});

	it("never trusts a code it can't check", async () => {
		fakeDb.configured = false;
		expect(await isValidInviteCode("asoebi", "ADA111")).toBe(false);
	});
});

describe("addGuest", () => {
	it("gives each guest a fresh code", async () => {
		const guest = await addGuest({ name: "Uche Obi", category: "Others", plusOne: 0, asoebi: false, groomsmen: false });
		expect(guest.code).toMatch(/^[A-Z2-9]{6}$/);
		expect(await resolveInvitee("guest", guest.code)).toMatchObject({ name: "Uche Obi" });
	});
});

describe("validateInterestForm", () => {
	it("accepts a complete submission with a local WhatsApp number", () => {
		expect(validateInterestForm(parseInterestFormData(form())).ok).toBe(true);
	});

	it("accepts an international WhatsApp number", () => {
		const result = validateInterestForm(
			parseInterestFormData(form({ [INTEREST_FIELD.whatsapp]: "+44 7700 900123" })),
		);
		expect(result.ok).toBe(true);
	});

	it("reports every missing or invalid field", () => {
		const result = validateInterestForm(
			parseInterestFormData(
				form({
					[INTEREST_FIELD.fullName]: "",
					[INTEREST_FIELD.email]: "not-an-email",
					[INTEREST_FIELD.whatsapp]: "call me",
					[INTEREST_FIELD.events]: "reception",
				}),
			),
		);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(Object.keys(result.fieldErrors).sort()).toEqual(
			[INTEREST_FIELD.email, INTEREST_FIELD.events, INTEREST_FIELD.fullName, INTEREST_FIELD.whatsapp].sort(),
		);
	});
});

describe("interest API", () => {
	it("returns 503 when there's no database", async () => {
		fakeDb.configured = false;
		const res = await call(postJoin, form());
		expect(res.status).toBe(503);
	});

	it("saves a join sign-up on the groomsmen list with the guest's code", async () => {
		const res = await call(postJoin, form({ c: "ada111" }));
		expect(res.status).toBe(200);
		expect(await listSignups("groomsmen")).toEqual([
			expect.objectContaining({
				code: "ADA111",
				name: "Ada Obi",
				email: "ada@example.com",
				whatsapp: "+2348031234567",
				events: "Both",
				status: "Pending",
			}),
		]);
		expect(await listSignups("asoebi")).toEqual([]);
	});

	it("saves an asoebi sign-up on the asoebi list", async () => {
		const res = await call(postAsoebi, form({ c: "CHI222", [INTEREST_FIELD.fullName]: "Chidi Okafor" }));
		expect(res.status).toBe(200);
		expect(await listSignups("asoebi")).toEqual([expect.objectContaining({ code: "CHI222", events: "Both" })]);
	});

	it("refuses a second registration from the same link without saving", async () => {
		expect((await call(postJoin, form({ c: "ADA111" }))).status).toBe(200);
		const res = await call(postJoin, form({ c: "ADA111" }));
		expect(res.status).toBe(409);
		expect(await res.json()).toMatchObject({ ok: false, kind: "duplicate" });
		expect(await listSignups("groomsmen")).toHaveLength(1);

		// The same guest can still register for the other list.
		expect((await call(postAsoebi, form({ c: "ADA111" }))).status).toBe(200);
	});

	it("rejects codes that aren't ticked for the page", async () => {
		// Chidi is ticked for Asoebi but not Groomsmen.
		const res = await call(postJoin, form({ c: "CHI222" }));
		expect(res.status).toBe(403);
		expect(await listSignups("groomsmen")).toEqual([]);
	});

	it("rejects a WhatsApp number that isn't a real number", async () => {
		const res = await call(postJoin, form({ [INTEREST_FIELD.whatsapp]: "0803" }));
		expect(res.status).toBe(400);
		expect((await res.json()).fieldErrors).toHaveProperty(INTEREST_FIELD.whatsapp);
		expect(await listSignups("groomsmen")).toEqual([]);
	});

	it("requires a WhatsApp number but not an email", async () => {
		const res = await call(postJoin, form({ [INTEREST_FIELD.whatsapp]: "" }));
		expect(res.status).toBe(400);
		expect((await res.json()).fieldErrors).toHaveProperty(INTEREST_FIELD.whatsapp);

		const noEmail = await call(postJoin, form({ c: "NGO333", [INTEREST_FIELD.email]: "" }));
		expect(noEmail.status).toBe(200);
	});

	it("drops honeypot submissions without saving", async () => {
		const res = await call(postJoin, form({ [INTEREST_HONEYPOT_FIELD]: "Acme" }));
		expect(res.status).toBe(200);
		expect(await listSignups("groomsmen")).toEqual([]);
	});
});

describe("setSignupStatus", () => {
	it("marks a confirmed guest on the list, keeping other sources", async () => {
		await call(postJoin, form({ c: "ADA111" }));
		await call(postAsoebi, form({ c: "ADA111" }));
		const [groomsmen] = await listSignups("groomsmen");
		const [asoebi] = await listSignups("asoebi");

		expect(await setSignupStatus(groomsmen.id, "Confirmed")).toBe(true);
		expect(await setSignupStatus(asoebi.id, "Confirmed")).toBe(true);
		const ada = fakeDb.guest.rows.find((g) => g.code === "ADA111")!;
		expect(ada.source).toBe("Groomsmen, Asoebi");
		expect(ada.plusOne).toBe(1);
		expect((await listSignups("groomsmen"))[0].status).toBe("Confirmed");
	});

	it("records a confirmed groomsman as coming, to the events they chose", async () => {
		await call(postJoin, form({ c: "ADA111", [INTEREST_FIELD.events]: "traditional" }));
		const [signup] = await listSignups("groomsmen");
		await setSignupStatus(signup.id, "Confirmed");
		const ada = fakeDb.guest.rows.find((g) => g.code === "ADA111")!;
		expect(fakeDb.rsvp.rows).toHaveLength(1);
		expect(fakeDb.rsvp.rows[0]).toMatchObject({
			guestId: ada.id,
			name: ada.name,
			attending: true,
			phone: "+2348031234567",
			email: "ada@example.com",
			traditional: true,
			white: false,
			relationship: "Groomsman",
		});
	});

	it("keeps a groomsman's own reply when confirming them", async () => {
		await call(postJoin, form({ c: "ADA111" }));
		const ada = fakeDb.guest.rows.find((g) => g.code === "ADA111")!;
		await fakeDb.rsvp.create({ data: { guestId: ada.id, name: "Ada Obi", attending: false } });
		const [signup] = await listSignups("groomsmen");
		await setSignupStatus(signup.id, "Confirmed");
		expect(fakeDb.rsvp.rows).toHaveLength(1);
		expect(fakeDb.rsvp.rows[0].attending).toBe(false);
	});

	it("doesn't record a reply for a confirmed asoebi sign-up", async () => {
		await call(postAsoebi, form({ c: "ADA111" }));
		const [signup] = await listSignups("asoebi");
		await setSignupStatus(signup.id, "Confirmed");
		expect(fakeDb.rsvp.rows).toHaveLength(0);
	});

	it("only changes the status when declining", async () => {
		await call(postJoin, form({ c: "ADA111" }));
		const [signup] = await listSignups("groomsmen");
		await setSignupStatus(signup.id, "Declined");
		expect(fakeDb.guest.rows.find((g) => g.code === "ADA111")).toMatchObject({ source: "", plusOne: 0 });
		expect(fakeDb.rsvp.rows).toHaveLength(0);
	});

	it("reports a sign-up that no longer exists", async () => {
		expect(await setSignupStatus("nope", "Confirmed")).toBe(false);
	});
});
