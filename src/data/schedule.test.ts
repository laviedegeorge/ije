import { describe, expect, it } from "vitest";
import { celebrationEvents, rsvpDeadlineNote, rsvpOpenFor, schedule } from "@/data/schedule";

describe("rsvpOpenFor", () => {
	it("closes each celebration at 4 pm on its day, Owerri time", () => {
		const at = (iso: string) => rsvpOpenFor(new Date(iso));
		expect(at("2026-12-23T15:59:59+01:00")).toEqual({ traditional: true, white: true });
		expect(at("2026-12-23T16:00:00+01:00")).toEqual({ traditional: false, white: true });
		expect(at("2026-12-26T15:59:59+01:00")).toEqual({ traditional: false, white: true });
		expect(at("2026-12-26T16:00:00+01:00")).toEqual({ traditional: false, white: false });
	});

	it("says when to reply by for what is still open", () => {
		expect(rsvpDeadlineNote(new Date("2026-12-20T12:00:00+01:00"))).toMatch(/4 pm on December 23 .* 4 pm on December 26/);
		expect(rsvpDeadlineNote(new Date("2026-12-24T12:00:00+01:00"))).toBe("Please reply by 4 pm on December 26 for the church wedding.");
		expect(rsvpDeadlineNote(new Date("2026-12-27T12:00:00+01:00"))).toBeNull();
	});
});

describe("schedule", () => {
	it("shows every venue, address and map to everyone", () => {
		const [trad, church, reception] = schedule.days.flatMap((d) => d.events);
		expect(trad).toMatchObject({ venue: expect.any(String), mapHref: expect.any(String), directions: expect.any(String) });
		expect(church).toMatchObject({ venue: "St. James Anglican Church", mapHref: expect.any(String) });
		expect(reception).toMatchObject({ venue: "Keli's Event Center", mapHref: expect.stringContaining("Keli") });
	});

	it("puts the addresses in the calendar entries", () => {
		expect(celebrationEvents.traditional.location).toMatch(/Ibekwe's Compound/);
		expect(celebrationEvents.white.location).toMatch(/St\. James/);
		expect(celebrationEvents.white.details).toMatch(/Keli's Event Center/);
	});
});
