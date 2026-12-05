# Wedding website

An Astro site (server output, deployed on Vercel) for a couple's wedding: a 3D garden home page
(the invitation, with the RSVP for invited guests), schedule, travel, FAQ, things to do, asoebi
and a wedding-train sign-up. The guest list, RSVPs and sign-ups live in a Neon Postgres database
(through Prisma), managed from `/admin`.

```sh
corepack enable pnpm   # once per machine; uses the pnpm version pinned in package.json
pnpm install
pnpm dev               # http://localhost:4321
pnpm test
pnpm build
```

pnpm is pinned to 11.x via `packageManager` in `package.json`. pnpm 12 ships as a native
binary that Corepack can't run yet (Corepack 0.36); revisit when Corepack supports it.
On Vercel, set `ENABLE_EXPERIMENTAL_COREPACK=1` so builds use the same pinned version.

## Setting the site up for a new couple

### 1. Identity and settings: `src/config/event.ts`

Names, dates, location, RSVP deadline, production URL, gift account details,
and which pages are switched on. Everything that repeats across the site reads from here.
Disabled pages return 404 and drop out of the nav (restart `pnpm dev` after toggling one).

### 2. Page content: `src/data/`

| File | Page |
|---|---|
| `homeInvite.ts` | Home page garden: chapters, photos, wording (with `src/components/garden/HomeChapters.astro`) |
| `site-nav.ts` | Header nav |
| `schedule.ts` | Schedule: events, times, venues, map and calendar links |
| `travel-flights.ts`, `travel-hotels.ts`, `travel-visa.ts` | Travel |
| `things-to-do.ts` | Things to do |
| `faq.ts` | FAQ |
| `interestPages.ts` | Asoebi and Join / wedding train: tab text, fabric photos, form copy |
| `about-wedding-party.ts` | Wedding party |

Some copy still lives in the page descriptions in `src/pages/*.astro`. Search for the previous
couple's names, cities and dates before launch.

#### The home page: invitation and RSVP

Everyone on the guest list has a code, and their personal invitation link is
`/?n=ada&c=K7Q2M9`: the code `c` says who they are, the first name `n` only personalises the
link. With it, the home page opens on a sealed envelope addressed to them, and the garden has an
**RSVP** chapter. Guests can accept or decline, and replying again from the same link changes
their reply. A plus one is offered only to guests whose **Plus ones** is above 0.

Without a link (or with a code that isn't on the list) the home page goes straight into the
garden, with the details but no envelope and no RSVP. Nothing else on the site offers an RSVP;
old `/rsvp` links redirect to the home page. Switching the `rsvp` page off in
`src/config/event.ts` removes the RSVP chapter and `/api/rsvp`.

#### Personal-link pages: `/asoebi` and `/join`

Both pages open only through a personal link such as `/asoebi?n=ada&c=K7Q2M9`, for guests
ticked **Asoebi** or **Groomsmen** on the guest list. Each page has Traditional and White Wedding
tabs and an "I'm interested" form (name, email, WhatsApp, Traditional / White / Both). Sign-ups
arrive as **Pending**, one per guest per page. The pages are not in the nav.

#### Admin page: `/admin`

Signed in with `ADMIN_CODE`. Four tabs:

- **Guests**: everyone on the list, with their reply, and their invitation link (plus asoebi /
  groomsmen links if ticked) to copy or send on WhatsApp. Search by name or code, filter by
  reply. **Add guest** gives a new guest a code and shows their links; **Edit** changes details
  but never the code; **Remove** stops their links working (their RSVP is kept).
- **RSVPs**: totals (people coming counts plus ones) and every reply, newest change first.
- **Asoebi**, **Groomsmen**: sign-ups with **Confirm** / **Decline**. Confirming marks the
  guest: Source gains "Asoebi" / "Groomsmen" and Plus ones becomes at least 1.

**Download CSV** exports the guest list with each reply, for Excel or Google Sheets. Links use
the address the admin page is open on.

#### Page loaders

Pages choose a full-screen loader through `BaseLayout`'s `loader` prop
(`src/components/loader/PageLoader.astro`): `seal` on the asoebi and join
pages (the card greets the guest by first name), and `curtain` with a page title and photo
elsewhere. Home and the seal play once per visit; a tap or key press skips them, and visitors who
reduce motion never see them. Background photos are in `public/assets/loaders/`.

### 3. Images: `public/`

- `public/assets/couple/1.jpeg` (home hero) and `1–4.webp` (home marquee, gate background)
- `public/assets/monogram-*.webp` (header logo, password page) and the city `.webp` images
- Favicons (`favicon.ico`, `favicon-*.png`, `apple-touch-icon.png`, `android-chrome-*.png`)
  and `site.webmanifest`

Files in `public/` are served directly and are **not** behind the password gate.

### 4. Database: Neon Postgres via Prisma

The schema is `prisma/schema.prisma`: **Guest** (code, name, category, plus ones, asoebi /
groomsmen ticks), **Rsvp** (one per guest) and **Signup** (asoebi / groomsmen). The site connects
through `src/lib/db.ts`. Use a new database per couple: never reuse the previous couple's, it
holds their guests' personal data.

**Set it up on Vercel:**

1. Vercel → the project → **Storage** → **Create Database** → **Neon** (Serverless Postgres),
   and connect it to the project for all environments. This sets `DATABASE_URL` (pooled) and
   `DATABASE_URL_UNPOOLED` (direct).
2. Redeploy. The build runs `prisma migrate deploy`, which creates or updates the tables, then
   `astro build`.
3. Locally: `vercel link`, then `vercel env pull .env.local` to get the same variables.

**Changing the schema:** edit `prisma/schema.prisma`, run `pnpm db:migrate` (needs
`.env.local`) to write a migration in `prisma/migrations/`, and commit it with the change.
`pnpm install` and the build run `prisma generate`; the client is written to `src/generated/`
(not committed).

**Moving over from the Google Sheet** (Cynthia & Kelechi's site used one before): with
`APPS_SCRIPT_URL`, `APPS_SCRIPT_SECRET` and the Neon variables in `.env.local`, run
`pnpm db:import-sheets --dry-run` to see what it found, then `pnpm db:import-sheets`. It copies the
Guests, RSVPs, Asoebi and Groomsmen tabs; guests keep their codes, so links already sent keep
working. Running it again skips anything already copied. RSVPs sent before personal links are
matched to a guest only when exactly one guest has the same name; the rest show on the RSVPs tab
without a guest.

**If the database can't be reached**, invitation links show the public garden, forms say "try
again", and `/admin` says it couldn't read the lists. Errors are logged in Vercel as `[guests]`,
`[rsvp]`, `[signup]` and `[admin]`. Without `DATABASE_URL` at all (local development), personal
links are trusted and show the name from the link, but nothing can be saved.

### 5. Environment variables (Vercel → Project → Settings → Environment Variables)

See `.env.example`.

| Variable | Purpose |
|---|---|
| `SITE_GATE_PASSWORD` | Password for the whole site, used only when `passwordGate` is `true` in `src/config/event.ts`. Checked server-side only. |
| `DATABASE_URL` | Neon pooled connection, set by the Neon integration. |
| `DATABASE_URL_UNPOOLED` | Neon direct connection, for migrations. Set by the integration. |
| `ADMIN_CODE` | Code for `/admin`. Empty = admin page off. Long, and different from the site password. |
| `TELEGRAM_BOT_TOKEN` | Bot token from @BotFather, for alerts. Empty = alerts off. |
| `TELEGRAM_CHAT_ID` | The chat the alerts go to (a group ID starts with `-`). |

Do not prefix secrets with `PUBLIC_`; Astro ships those to the browser.

### 6. Telegram alerts (optional)

Every RSVP (new or changed, yes or no), asoebi and groomsmen sign-up sends a message to a Telegram chat
(`src/util/notify.ts`). If Telegram can't be reached, the submission still succeeds.

1. In Telegram, message **@BotFather**, send `/newbot` and follow the prompts. Copy the token.
2. Create a group, add the bot, and send any message in it (or just message the bot directly).
3. Open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy `"chat":{"id": …}`. A group's
   ID is negative, e.g. `-1001234567890`.
4. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in Vercel (and `.env` locally), then redeploy.

## How the password gate works

The gate is off while `passwordGate` is `false` in `src/config/event.ts` (the default for
Cynthia & Kelechi): the site is open, the RSVP, `/asoebi` and `/join` still need a valid invite code, and
`/admin` its `ADMIN_CODE`. Set it to `true` (and set `SITE_GATE_PASSWORD`) to turn it back on.

`src/middleware.ts` redirects every page request without a valid `site_gate` cookie to
`/unlock` (API routes get a 401). The form posts to `/api/unlock`, which compares the password
on the server and sets an HttpOnly cookie signed with the password (valid 36 hours). Changing
the password signs everyone out.

Pages must stay server-rendered for the gate to apply: don't add `export const prerender = true`
to a page that should be private.

## Known limitations

Open issues to keep in mind (or fix) before handing the site to a couple.

**Security and privacy**

- **Images are public.** Everything in `public/` (couple photos, logo) is served straight from
  Vercel's CDN, bypassing the middleware, so anyone with a direct URL can open it. To protect
  them, move them out of `public/` and serve them through a route the middleware covers.
- **No limit on password attempts.** `/api/unlock` accepts unlimited guesses. Use a password
  that isn't easy to guess. A fix
  would be rate limiting per IP (e.g. Vercel Firewall rules or Upstash Redis).
- **One shared password.** Every guest uses the same password, so it can be passed on freely,
  and revoking access means changing it, which signs everyone out.
- **Prerendered pages skip the gate.** Middleware only runs for server-rendered pages; adding
  `export const prerender = true` to a page makes it public.
- **Codes are the only key.** Anyone with a guest's link can see and change their RSVP. Codes are
  six random characters (nearly 900 million combinations), so they can't practically be guessed,
  but a forwarded link works for whoever has it.
- **Form spam.** The forms only have a honeypot field: no captcha or rate limit. The RSVP and
  sign-up forms need a valid guest code.
- **Spreadsheet exports must escape cells.** Values that start with `=`, `+`, `-` or `@`
  become formulas in Excel / Google Sheets. Pass every user-supplied cell through
  `sanitizeSheetCell` (`src/util/sheetCell.ts`), as the CSV export does.

**Development**

- `pnpm dev` doesn't hot-reload `src/middleware.ts` or config it imports: restart after
  toggling a page in `src/config/event.ts`.
- `astro check` needs `@astrojs/check`, which isn't installed. `tsc` also reports missing
  Node types (`@types/node`) and two existing type errors in the test files; the build is
  unaffected.
