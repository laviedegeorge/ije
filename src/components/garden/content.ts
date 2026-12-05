// Everything a garden invitation shows, ported from Wedoo's Garden Experience template. The same
// garden serves two invitations: the wedding invitation on the home page (src/data/homeInvite.ts)
// and Cynthia's letter to Nonye on /ff (src/data/ffInvite.ts).

export type GardenPhoto = {
  /** The picture, or a video's poster frame. */
  src: string;
  /** Smaller copy for grids; falls back to src. */
  thumb?: string;
  /** A video that plays when the picture is opened. */
  video?: string;
  caption: string;
  /** Horizontal focus for cover-cropping, 0 = left edge, 1 = right edge. */
  focusX?: number;
};

export type GardenGathering = {
  day: string;
  time: string;
  /** Short line for the painted board in the garden. */
  boardWhen: string;
  name: string;
  /** Short name for the painted board in the garden. */
  boardName: string;
  details: string;
};

/**
 * Every place in the garden. An invitation lists the ones it uses in `chapters`; the objects of
 * the others still stand in the garden, but nothing flies to them.
 *   story     the portrait on the easel        memories  the photos on the left hedge
 *   days      the painted board                travel    the signpost
 *   ask       the table with the card          registry  the table of wrapped gifts
 */
export type ChapterId = "welcome" | "story" | "memories" | "days" | "travel" | "ask" | "registry";

export type GardenChapter = { id: ChapterId; label: string };

export type GardenContent = {
  names: [string, string];
  /**
   * Whether the garden opens from a sealed envelope addressed to the guest. Without one the guest
   * lands straight in the garden (the home page for visitors without an invitation).
   */
  sealed: boolean;
  /** Who the invitation is from, and who it is addressed to (both on the envelope). */
  from: string;
  guestName: string;
  /** Pressed into the wax seal. */
  sealInitials: string;
  /** Above the envelope, e.g. "You are invited". */
  envelopeKicker: string;
  /** The chapters, in order. The first is always "welcome". */
  chapters: GardenChapter[];
  /** The header button that jumps to a chapter, e.g. RSVP. Left out when the chapters go in order. */
  cta?: { label: string; chapter: ChapterId };
  /**
   * light: warm paper chrome over the garden, as on Wedoo's template. dark: smoked glass chrome
   * and a white monogram.
   */
  theme: "light" | "dark";
  /** Font-family values for lettering in the 3D scene; the page loads the fonts. */
  fonts: { display: string; body: string };
  /** The countdown runs to this moment (ISO 8601 with UTC offset). */
  eventDate: string;
  dateLabel: string;
  city: string;
  cardPlace: string;
  /** Lettering on the invitation card on the table: a line above the names and one at the foot. */
  card: { top: string; foot: string };
  /** The heading painted on the board. */
  boardTitle: string;
  /** The portrait on the easel, and the story told when the easel is a chapter. */
  story: { eyebrow: string; headline: string; paragraphs: string[]; portrait: GardenPhoto };
  gathering: { eyebrow: string; headline: string; intro?: string; items: GardenGathering[] };
  /** Up to three signs on the signpost (the travel chapter). */
  signs?: string[];
  /**
   * The guest walks the chapters in order with the back and next buttons only: the chapter bar
   * just shows where she is, and the labels, objects and header button that jump ahead are left out.
   */
  inOrder?: boolean;
  /** The three pictures hung on the hedge. */
  wall: GardenPhoto[];
  gallery: GardenPhoto[];
  /**
   * Either an audio file (src) or a Spotify track id (spotify); it starts when the seal is broken.
   * The header button pauses the audio file, or shows the Spotify player.
   */
  song?: { title: string; artist: string; src?: string; spotify?: string };
  /** The question on /ff. The card on the table asks it when present. */
  ask?: {
    eyebrow: string;
    /** Shown after the guest's name: "Nonye, will you be my chief bridesmaid?" */
    question: string;
    /** The role, lettered large on the card on the table. */
    role: string;
    paragraphs: string[];
    /** Signed under the letter, before the buttons; line breaks are kept. */
    signoff?: string;
    yesLabel: string;
    waitLabel: string;
    waitMessage: string;
    /** International format; the yes opens a WhatsApp chat with this number. */
    whatsApp: string;
    reply: string;
    doneTitle: string;
    doneMessage: string;
  };
};

/** Opens WhatsApp with the reply typed in, ready to edit and send. */
export const replyHref = ({ whatsApp, reply }: { whatsApp: string; reply: string }): string =>
  `https://wa.me/${whatsApp.replace(/\D/g, "")}?text=${encodeURIComponent(reply)}`;
