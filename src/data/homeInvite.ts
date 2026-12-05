/**
 * Content for the home page: the wedding as a 3D garden, after Wedoo's Garden Experience template.
 * An invited guest opens it from their personal link (/?n=ada&c=CODE, the code from the guest list):
 * the envelope is addressed to them and the RSVP is one of the chapters. Everyone else lands
 * straight in the garden, with the details but no RSVP. The wedding details come from
 * src/config/event.ts and src/data/schedule.ts.
 */
import type { GardenContent, GardenGathering, GardenPhoto } from "@/components/garden/content";
import { coupleNames, event } from "@/config/event";
import { isRsvpOpen, scheduleFor, type ScheduleEvent } from "@/data/schedule";

const photo = (n: number | string, caption: string, focusX?: number): GardenPhoto => ({
	src: `/assets/couple/${n}.webp`,
	caption,
	focusX,
});

const couple = {
	hero: photo("hero", coupleNames),
	p4: photo(4, "Together"),
	p5: photo(5, "Side by side"),
	p6: photo(6, "Cynthia & Kelechi"),
	p7: photo(7, "Just us"),
	p8: photo(8, "Always"),
};

/** An event's place for the Schedule chapter: the venue on the day, otherwise when it'll be shared. */
const place = (e: ScheduleEvent) => (e.venue ? `${e.venue}, ${e.location}.` : `In Owerri. ${e.addressNote ?? ""}`.trim());

/** The celebrations, as the board and the Schedule chapter show them at `now`. */
const celebrationsAt = (schedule: ReturnType<typeof scheduleFor>): GardenGathering[] => {
	const [traditionalDay, churchDay] = schedule.days;
	const traditional = traditionalDay.events[0];
	const [church, reception] = churchDay.events;
	return [
		{
			day: "Wed, Dec 23",
			time: traditional.timeLabel ?? "",
			boardWhen: "Wednesday 23 · 1 pm",
			name: traditional.title,
			boardName: "Traditional",
			details: place(traditional),
		},
		{
			day: "Sat, Dec 26",
			time: church.timeLabel ?? "",
			boardWhen: "Saturday 26 · 10 am",
			name: church.title,
			boardName: "Church wedding",
			details: place(church),
		},
		{
			day: "Sat, Dec 26",
			time: "After church",
			boardWhen: "Saturday 26 · after church",
			name: "Reception",
			boardName: "Reception",
			details: reception.venue ? `${church.notes} ${place(reception)}` : (church.notes ?? ""),
		},
	];
};

/** The home page's own wording for its chapters (see HomeChapters.astro). */
export type HomeInviteContent = GardenContent & {
	welcome: { eyebrow: string; note: string };
	gallery: GardenPhoto[];
	/** Travel & dress: each celebration's venue, directions and colours of the day. */
	venues: { dayLabel: string; event: ScheduleEvent }[];
	/** The RSVP chapter, for an invited guest only. */
	rsvp: {
		/** The `c` of their link; the reply is saved against it. */
		code: string;
		/** Whether the guest may bring a plus one: their Plus Ones on the guest list, or unknown. */
		plusOne: boolean;
		deadline: string;
		/** False once the deadline has passed: the chapter says so instead of showing the form. */
		open: boolean;
	} | null;
	/** International format; for guests with questions, or who can't come. */
	whatsApp: string;
	gifts: { bankName: string; accountNumber: string; accountName: string };
};

/** The invited guest, or null for a visitor. plusOne is null when there's no guest list to read. */
export type HomeGuest = { name: string; code: string; plusOne: number | null } | null;

export function homeInviteContent(guest: HomeGuest, now: Date = new Date()): HomeInviteContent {
	const schedule = scheduleFor(now);
	// "story" (the easel) joins between Welcome and Gallery once there is a story to tell; until then
	// the portrait on the easel is part of the scenery.
	const chapters: GardenContent["chapters"] = [
		{ id: "welcome", label: "Welcome" },
		{ id: "memories", label: "Gallery" },
		{ id: "days", label: "Schedule" },
		{ id: "travel", label: "Travel & dress" },
		...(guest ? [{ id: "ask" as const, label: "RSVP" }] : []),
		{ id: "registry", label: "Registry" },
	];
	return {
		names: [event.partnerOne.firstName, event.partnerTwo.firstName],
		sealed: guest !== null,
		from: coupleNames,
		guestName: guest?.name ?? "",
		sealInitials: `${event.partnerOne.firstName[0]}&${event.partnerTwo.firstName[0]}`,
		envelopeKicker: "You are invited",
		chapters,
		cta: guest ? { label: "RSVP", chapter: "ask" } : undefined,
		theme: "light",
		fonts: { display: '"Caudex"', body: '"Manrope"' },
		eventDate: event.countdownTarget,
		dateLabel: event.dateLabel,
		city: "Owerri",
		cardPlace: event.locationLabel,
		card: { top: "Together with their families", foot: guest ? "Kindly RSVP" : "Owerri · Imo State" },
		boardTitle: "The celebrations",
		welcome: {
			eyebrow: "Together with their families",
			note: "Tap anything in the garden to explore.",
		},
		story: { eyebrow: "Our story", headline: "", paragraphs: [], portrait: couple.p6 },
		gathering: { eyebrow: "Schedule", headline: "Two days of celebration", items: celebrationsAt(schedule) },
		signs: ["Traditional · Dec 23", "Wedding · Dec 26", "Colours of the day"],
		wall: [couple.p4, couple.p7, couple.p5],
		gallery: [couple.hero, couple.p4, couple.p5, couple.p6, couple.p7, couple.p8],
		venues: schedule.days.flatMap((day) => day.events.map((event) => ({ dayLabel: day.dayLabel, event }))),
		rsvp: guest && {
			code: guest.code,
			plusOne: guest.plusOne === null || guest.plusOne > 0,
			deadline: event.rsvpDeadline.label,
			open: isRsvpOpen(now),
		},
		whatsApp: event.contactWhatsApp,
		gifts: event.gifts,
	};
}
