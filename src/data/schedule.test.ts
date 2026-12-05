import { describe, expect, it } from "vitest";
import { celebrationEventsFor, owerriDate, scheduleFor } from "@/data/schedule";

const at = (iso: string) => scheduleFor(new Date(iso)).days.map((d) => d.events[0]);

describe("scheduleFor", () => {
	it("hides every address and map before the days", () => {
		for (const e of at("2026-12-05T12:00:00+01:00")) {
			expect(e).not.toHaveProperty("venue");
			expect(e).not.toHaveProperty("mapHref");
			expect(e).not.toHaveProperty("directions");
			expect(e.addressNote).toMatch(/shared here on/);
		}
	});

	it("shows the traditional marriage's address on December 23 only, Owerri time", () => {
		const [trad, church] = at("2026-12-22T23:30:00Z"); // 00:30 on the 23rd in Owerri
		expect(trad).toMatchObject({ venue: expect.any(String), mapHref: expect.any(String), directions: expect.any(String) });
		expect(church.venue).toBeUndefined();
		expect(at("2026-12-23T23:30:00Z")[0].venue).toBeUndefined(); // 00:30 on the 24th
	});

	it("shows the church's address on December 26 only", () => {
		const [trad, church] = at("2026-12-26T09:00:00+01:00");
		expect(church).toMatchObject({ venue: "St. James Anglican Church", mapHref: expect.any(String) });
		expect(trad.venue).toBeUndefined();
		expect(trad.addressNote).toBe("This celebration has taken place.");
		expect(at("2026-12-27T08:00:00+01:00")[1].venue).toBeUndefined();
		const reception = (iso: string) => scheduleFor(new Date(iso)).days[1].events[1];
		expect(reception("2026-12-26T09:00:00+01:00")).toMatchObject({ venue: "Keli's Event Center", mapHref: expect.stringContaining("Keli") });
		expect(reception("2026-12-25T09:00:00+01:00").venue).toBeUndefined();
		expect(reception("2026-12-25T09:00:00+01:00").mapHref).toBeUndefined();
	});

	it("keeps the address out of calendar entries until the day", () => {
		expect(celebrationEventsFor(new Date("2026-12-05T12:00:00Z")).white.location).toBe("Owerri, Imo State, Nigeria");
		expect(celebrationEventsFor(new Date("2026-12-26T12:00:00Z")).white.location).toMatch(/St\. James/);
		expect(owerriDate(new Date("2026-12-25T23:00:00Z"))).toBe("2026-12-26");
	});
});
