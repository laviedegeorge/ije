import { coupleNames, event } from "@/config/event";
import { googleCalendarHref, icsHref, type CalendarEvent } from "@/util/calendar";

export type ScheduleEventIcon = "marriage" | "church" | "reception" | "party";

export type ColorOfTheDay = {
  name: string;
  /** Swatch colour shown next to the name. */
  hex: string;
};

export type ScheduleEvent = {
  icon?: ScheduleEventIcon;
  title: string;
  timeLabel?: string;
  /**
   * The venue, its address, the map and the directions are only given out on the day itself
   * (see scheduleFor); on any other day they are left out and addressNote says why.
   */
  venue?: string;
  location?: string;
  /** Who to call for directions: shared with the address. */
  directions?: string;
  /** Instead of the address, on the days it isn't shown. */
  addressNote?: string;
  notes?: string;
  colorsOfTheDay?: ColorOfTheDay[];
  mapHref?: string;
  googleCalendarHref?: string;
  appleCalendarHref?: string;
};

export type ScheduleDay = {
  id: string;
  /** The day in Owerri, YYYY-MM-DD. */
  date: string;
  dayLabel: string;
  /** "Wednesday, December 23". */
  shortLabel: string;
  events: ScheduleEvent[];
};

export type SchedulePageData = {
  eyebrow: string;
  title: string;
  days: ScheduleDay[];
};

/** Google Maps search link for an address (use a maps.app.goo.gl pin instead when you have one). */
const makeMapSearchHref = (query: string): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

/** Colours sampled from the invitation cards. */
const palette = {
  brown: { name: "Brown", hex: "#502c16" },
  green: { name: "Green", hex: "#88976e" },
  burntOrange: { name: "Burnt Orange", hex: "#9f4b27" },
  champagneGold: { name: "Champagne Gold", hex: "#deba7e" },
  tan: { name: "Tan", hex: "#d4bea7" },
  black: { name: "Black", hex: "#000000" },
  burgundy: { name: "Burgundy", hex: "#6d1f2f" },
} satisfies Record<string, ColorOfTheDay>;

const traditionalColors = [
  palette.brown,
  palette.green,
  palette.burntOrange,
  palette.champagneGold,
  palette.tan,
];
const churchColors = [
  palette.brown,
  palette.tan,
  palette.green,
  palette.black,
  palette.champagneGold,
  palette.burgundy,
];

const colorsLabel = (colors: ColorOfTheDay[]): string =>
  `Colours of the day: ${colors.map((c) => c.name).join(", ")}`;

const traditionalAddress =
  "Late Mr. Kenneth Chukwuma Ibekwe's Compound, Umunebo Obokwu, Obinze, Owerri West LGA, Imo State, Nigeria";
const churchAddress = "St. James Anglican Church, Uzii, Owerri, Imo State, Nigeria";
const receptionAddress = "Keli's Event Center, Owerri, Imo State, Nigeria";
/** Where the celebrations are, as said on the days the address isn't. */
const area = "Owerri, Imo State, Nigeria";

const TRADITIONAL_DAY = "2026-12-23";
const WHITE_WEDDING_DAY = "2026-12-26";

/** Today's date in Owerri (Africa/Lagos, which has no daylight saving), as YYYY-MM-DD. */
export const owerriDate = (now: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** Whether RSVPs are still taken at `now`: up to the end of the deadline day in Owerri. */
export const isRsvpOpen = (now: Date): boolean => owerriDate(now) <= event.rsvpDeadline.iso;

/**
 * The time to show the schedule for. In development `?preview-day=2026-12-23` pretends it is
 * that day in Owerri, to check what guests will see.
 */
export const scheduleNow = (url?: URL): Date => {
  const day = import.meta.env.DEV ? url?.searchParams.get("preview-day") : null;
  return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00+01:00`) : new Date();
};

/** The two celebrations as calendar entries, with the address only on the day. */
export const celebrationEventsFor = (now: Date) => {
  const today = owerriDate(now);
  return {
    traditional: {
      title: `${coupleNames}'s Traditional Marriage (Ịgba Nkwụ)`,
      start: "20261223T120000Z",
      end: "20261223T170000Z",
      location: today === TRADITIONAL_DAY ? traditionalAddress : area,
      details: colorsLabel(traditionalColors),
    },
    white: {
      title: `${coupleNames}'s Church Wedding & Reception`,
      start: "20261226T090000Z",
      end: "20261226T150000Z",
      location: today === WHITE_WEDDING_DAY ? churchAddress : area,
      details: `${
        today === WHITE_WEDDING_DAY ? `Reception at ${receptionAddress}` : "Reception"
      } follows immediately after the church service. ${colorsLabel(churchColors)}`,
    },
  } satisfies Record<"traditional" | "white", CalendarEvent>;
};

/** Every detail of each day, address included; scheduleFor decides what is shown. */
const fullSchedule = (now: Date): SchedulePageData => {
  const calendar = celebrationEventsFor(now);
  return {
    eyebrow: "Schedule",
    title: "Wedding Celebrations",
    days: [
      {
        id: "traditional-marriage",
        date: TRADITIONAL_DAY,
        dayLabel: "Wednesday, December 23, 2026",
        shortLabel: "Wednesday, December 23",
        events: [
          {
            icon: "marriage",
            title: "Traditional Marriage (Ịgba Nkwụ)",
            timeLabel: "1:00 pm",
            venue: "Late Mr. Kenneth Chukwuma Ibekwe's Compound",
            location: "Umunebo Obokwu, Obinze, Owerri West LGA, Imo State, Nigeria",
            colorsOfTheDay: traditionalColors,
            directions: "For directions, call Mr. Bright (08038723638) or Christopher (07060969839).",
            mapHref: makeMapSearchHref("Umunebo Obokwu, Obinze, Owerri West, Imo State, Nigeria"),
            googleCalendarHref: googleCalendarHref(calendar.traditional),
            appleCalendarHref: icsHref([calendar.traditional]),
          },
        ],
      },
      {
        id: "church-wedding",
        date: WHITE_WEDDING_DAY,
        dayLabel: "Saturday, December 26, 2026",
        shortLabel: "Saturday, December 26",
        events: [
          {
            icon: "church",
            title: "Church Wedding",
            timeLabel: "10:00 am",
            venue: "St. James Anglican Church",
            location: "Uzii, Owerri, Imo State, Nigeria",
            colorsOfTheDay: churchColors,
            notes: "The reception follows immediately after the church service.",
            mapHref: "https://maps.app.goo.gl/7tFyDPf72jgfJ5hM8",
            googleCalendarHref: googleCalendarHref(calendar.white),
            appleCalendarHref: icsHref([calendar.white]),
          },
          {
            icon: "reception",
            title: "Reception",
            timeLabel: "After the church service",
            venue: "Keli's Event Center",
            location: "Owerri, Imo State, Nigeria",
            mapHref:
              "https://www.google.com/maps/place/Keli%27s+Events/@5.5084325,7.0242503,17z/data=!3m1!4b1!4m6!3m5!1s0x104259c33f555f39:0x13017165718e4cca!8m2!3d5.5084325!4d7.0268252!16s%2Fg%2F11f043hn0z",
          },
        ],
      },
    ],
  };
};

/**
 * The schedule as it should be shown at `now`: each day's venue, address, map and directions
 * appear on that day in Owerri only, before and after it there's a note in their place.
 */
export const scheduleFor = (now: Date): SchedulePageData => {
  const today = owerriDate(now);
  const schedule = fullSchedule(now);
  return {
    ...schedule,
    days: schedule.days.map((day) =>
      day.date === today
        ? day
        : {
            ...day,
            events: day.events.map(({ venue: _v, location: _l, mapHref: _m, directions: _d, ...event }) => ({
              ...event,
              addressNote:
                today < day.date
                  ? `The address and map will be shared here on ${day.shortLabel}.`
                  : "This celebration has taken place.",
            })),
          },
    ),
  };
};
