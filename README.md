# 🌍 GeoNerds

Free geography games for phone and computer, in English and German: flags, maps,
capitals, borders, cities, word puzzles and logic. No ads, no sign-up needed.
Live at [www.geo-nerds.com](https://www.geo-nerds.com).

Built with **Next.js 16 (App Router), TypeScript, Tailwind v4, Framer Motion, d3-geo and three.js**,
deployed on Vercel.

## Games

Names and texts live in `src/i18n/messages.ts`, settings in `src/games/registry.ts`,
categories in `src/games/categories.ts`. The how-to page, the sitemap, `llms.txt`
and the FAQ are built from the registry, so a new game appears there by itself.

**Flags & colours**

| Game | `/play/…` | What you do |
|------|---------|-------------|
| **Flag Quiz** | `flags` | Guess the country from its flag. |
| **Flag Scratch** | `flag-scratch` | Scratch a flag free and name it early. |
| **Colour the Flag** | `colorflag` | Paint each flag in its real colours. |
| **Flag Pie** | `flag-pie` | Which country has exactly these flag colours? |
| **Flag Mosaic** | `flag-mosaic` | Uncover a little, recognise the whole flag. |
| **Atlas Match** | `atlas-match` | Remember the cards and find the pairs. |

**Puzzles & words**

| Game | `/play/…` | What you do |
|------|---------|-------------|
| **Geo Groups** | `geo-groups` | Sort 16 countries into four secret groups. |
| **Letter Atlas** | `letter-atlas` | Guess the country letter by letter. |
| **Place Trails** | `place-trails` | Find place names that fill the whole grid. |
| **Geo Brackets** | `geo-brackets` | Solve clues from the inside out. |
| **Rare Finds** | `rare-finds` | The rarer your answer, the more it scores. |

**Maps & shapes**

| Game | `/play/…` | What you do |
|------|---------|-------------|
| **Find on Map** | `map-click` | Tap the right country on the map. |
| **Country Golf** | `country-golf` | Mini golf on real countries, city by city. |
| **Balloon Voyage** | `balloon-voyage` | Fly your balloon through the ring of the next country. |
| **Five Pins** | `five-pins` | Five places a day on a globe without borders. |
| **Sky Courier** | `sky-courier` | Fly cargo around the globe and find the way. |
| **City Finder** | `city-finder` | Pick a country and find its cities. |
| **Bigger Than You Think** | `size-up` | How often does one country fit into another? |
| **Outline Quiz** | `outline` | Name the country from its silhouette. |
| **Country Radar** | `country-radar` | Every guess shows how far and which way. |
| **Pin the Place** | `pin` | Drop your pin as close as you can. |
| **Map Jigsaw** | `jigsaw` | Put neighbouring countries back together. |
| **Draw the Outline** | `draw` | Draw a country with your finger. |
| **Atlas Blast** | `atlas-blast` | Place country-shaped blocks and clear lines. |
| **Rivers & Lakes** | `waters` | Name the highlighted river or lake. |
| **Adastra** | `adastra` | Name cities from their lights at night. |

**Logic & connections**

| Game | `/play/…` | What you do |
|------|---------|-------------|
| **Geo Grid** | `grid` | Nine fields, two clues each, nine countries. |
| **Geo Minesweeper** | `minesweeper` | Find hidden countries by logic. |
| **Border Chain** | `border-chain` | Find every neighbour before time runs out. |
| **Geo Connections** | `connections` | Build a chain through borders, languages and more. |
| **Who Am I?** | `neighbors` | Name the country from as few clues as you can. |
| **Land Route** | `route` | Travel border by border to your goal. |
| **World Empire** | `world-empire` | Conquer the map, question by question. |

**World knowledge**

| Game | `/play/…` | What you do |
|------|---------|-------------|
| **Capitals & Cities** | `capitals` | Name capitals, or the country of big cities. |
| **Speed Duel** | `speed-duel` | Be faster than your rival. |
| **Higher or Lower** | `higher-lower` | More or less? Build a streak. |
| **Rank It** | `ranking` | Put countries in the right order. |
| **Where's That From?** | `origin` | Animals, food, sports: which country? |
| **Name All** | `nameall` | List every country that fits the theme. |
| **Who Wants to Be a Geo-Nerd?** | `millionaire` | Climb the ladder as far as you can. |

**Seasonal**

| Game | `/play/…` | What you do |
|------|---------|-------------|
| **Sleigh Drop** | `sleigh-drop` | Drop each gift over the right country. |
| **Winter Customs** | `advent-doors` | Which winter custom belongs to which country? |
| **Midnight Chase** | `midnight-chase` | In which city does the New Year begin right now? |
| **Flag Fireworks** | `flag-fireworks` | Name the flag before the sparks fade. |
| **The Great Journey Home** | `journey-home` | Get everyone home by train in time for the Lunar New Year dinner. |
| **Lantern Light** | `sunset-lanterns` | Follow the sunset around the Earth and light a lantern in each city it reaches. |
| **Halfway Hearts** | `halfway-hearts` | Where exactly is halfway between two cities? |
| **Powder Planet** | `powder-planet` | Throw coloured powder at the right countries. |
| **Fool’s Atlas** | `fools-atlas` | Every map hides a prank. Can you spot it? |
| **Chick Parade** | `chick-parade` | Hop across a 3D globe, hatch the right eggs and lead the chicks to Easter Island. |
| **Midsummer Sun** | `midsummer-sun` | How long is the day in Cairo? Pull the flower wreath. |
| **Sea of Lights** | `sea-of-lights` | Every lamp switches its neighbours too. |
| **Ghost Countries** | `ghost-countries` | They no longer exist. Where do they haunt today? |
| **Advent Calendar** | `advent-calendar` | A little puzzle every day from 1 to 24 December. |

Seasonal games are listed only during their festival; their pages, scores and
duels keep working all year.

### Festivals

Twelve festivals bring their own games and dress the site up: Advent, Christmas,
New Year, Lunar New Year, Ramadan and Eid, Valentine's Day, Holi, Easter,
1 April, Midsummer, Diwali and Halloween. They come back every year by
themselves, by the visitor's own calendar, and nobody has to switch anything on.

- `src/lib/season.ts` holds the calendar. Fixed and computed dates (Easter,
  Midsummer Eve) never run out. Feasts that follow the moon are in tables from
  2027 to 2050 with their sources; a test asks for more years as soon as fewer
  than ten are left.
- Several festivals can be on at once. The nearest one sets the look, and all of
  their games share one shelf on the home page.
- `/?season=halloween` shows a festival before its time, `/?season=off` the
  everyday look. The names are in `SEASONS`.
- `docs/festival-sources.md` keeps the sources of all facts, what we left out on
  purpose, and what ages (the train times of The Great Journey Home, every year).
- A new festival needs its days in `season.ts`, its look in
  `src/app/season.css` and `src/components/season/hero-sky.tsx`, its words in
  `src/components/season/festival-words.ts` and its games in
  `src/games/categories.ts`.
- The Advent calendar opens one door a day from 1 to 24 December and is the same
  for everybody. The puzzles come from a seed per year, so do not touch
  `src/games/advent-calendar/puzzles.ts` or `lore.ts` in December: doors would
  change under the players.

The **daily** and **weekly challenge** mix rounds from these games into one run
that is the same for every player. **Speed Duel** is played live, against a
recorded run or against a bot.

### One play surface for every game

`src/components/game/` holds what all games share, so they feel like one product:

| Part | File |
|------|------|
| Start page, remembered settings | `setup-screen.tsx`, `setup-memory.ts` |
| Header with round, lives, streak, time and points | `hud.tsx` |
| Answer tiles (keys 1 to 4) and typed answers | `answers.tsx` |
| Dock with the right answer, a small globe and the reason | `answer-dock.tsx`, `locator-globe.tsx` |
| Rules and tips during a game | `game-help.tsx`, `how-to-text.tsx` |
| Result, map of the run, practising mistakes | `result-screen.tsx`, `run-map.tsx`, `review.tsx` |

Each game has its own colour (`src/games/look.ts`). Scores follow one formula
(base points, difficulty, speed, streak) in `src/lib/scoring.ts`; upper limits
for the leaderboard are in `src/lib/score-rules.ts`. `DESIGN.md` and
`PRODUCT.md` describe the look and the product rules.

Texts are held in both languages. Tests check that every game has a how-to in
the same short format and that both languages explain the same rules. English
uses British spelling.

### New-game features

Every game belongs to a permanent thematic category in `src/games/categories.ts`.
To feature a new release, set its optional `featuredSince` UTC launch timestamp
in `src/games/registry.ts`. Home places it in **New games** for one calendar month,
then automatically returns it to its permanent category without a redeploy.
Month ends are clamped to the last day of the following month. Open tabs refresh
at the boundary and on return from the background; an expired New filter falls
back to All games. Content updates do not reset the launch timestamp.
Adastra's first production publication was 6 October 2026 at 18:55:46 UTC; its
feature ends on 6 November 2026 at 18:55:46 UTC, under **Maps & shapes** thereafter.

The November 2026 overhaul retired twelve rarely played games and added five new ones; see [docs/geo-overhaul-2026-11-26.md](docs/geo-overhaul-2026-11-26.md) for data, reasons and research.

## Community ideas and duels

The compact Home feedback callout accepts game ideas, improvements and bug reports
from signed-in players or anonymous guests. Submissions are stored in Postgres;
failed sends retain the draft, and identical retries do not create duplicates.
Signed in as **TheCreator**, open `/admin/feedback` (or **View submissions** on
Home) to read all messages and mark them new/reviewed. This account is checked
against its signed session UID and database record on every admin request.

On `/challenges`, challenge a random GeoNerd, choose a player, offer one open
seat, or create an invitation link. The searchable player list includes all
registered accounts, even those without scores, and excludes your own account.
The signed-in-only `/api/challenges/users` endpoint returns public names in
alphabetical pages of 20, with case-insensitive literal search and keyset
pagination. No account IDs or private data are exposed; manual entry remains
available if browsing is temporarily unavailable.

Unaccepted invitations expire after three days. Acceptance starts a separate
seven-day play window; both players get the same seed and one attempt. Open
seats and links are claimed atomically, so only one opponent can accept. Link
recipients may join with a guest nickname, without creating an account. Guest
access uses a seven-day, challenge-scoped HttpOnly cookie: play and return to
the results in the same browser. Guest duels never enter public rankings.

Challenge round counts offer **10, 25, 50 or All**. All uses the game's complete
available pool for the selected settings (including difficulty/region where
applicable), with the same seed and order for both players. Internally `rounds=0`
is only the selection sentinel; submitted results keep their actual positive
question total. An atomic, guarded schema upgrade permits this new option without
rewriting historical invitations or attempts.

The header notification bell surfaces invitations, acceptance, declines,
cancellations, expiry, an opponent finishing and final results. Notifications
are stored per account and remain unread until acknowledged. Expiry is enforced
by the server on every challenge operation; expiry notifications are created
when the deadline is next observed. There is no email or browser-push service.
Implemented community improvements can earn an account-owned **Contributor**
badge and a personal thank-you notification. Grants are idempotent, attributed
to the submission's actual registered author, and published only in production.

The **Duels** tab on `/leaderboard` ranks completed Geo challenges: 3 points per
win, 1 per draw and 0 per loss, followed by win rate and wins for tie-breaking.
Equal standings share a rank. Filter by game or the current calendar month;
monthly results use completion time. Both attempts must exist, and unfinished,
cancelled, expired or guest challenges never count. Public standings expose
aggregates, not private invitations or opponents' unfinished results.

These features use the existing database/auth configuration below; additive
tables and indexes are created automatically.

Public player profiles at `/u/<name>` show earned badges from that account's
complete saved game history and community awards, including **Contributor** and
**Game Creator**. Queries use the registered account ID, never the visiting
browser's progress or a historical display name. Badge-only accounts can have
public profiles without scores. Per-country GeoDex and local-hour achievements
remain device-local and are not inferred or shared; the profile explains this.
Only earned badge IDs are public, not private submission or notification data.

## Adastra — places after dark

Inspired by **Adastra1995**'s community suggestion, Adastra asks players to
identify cities, metro areas, urban corridors and larger regions from real ISS
night photographs: street grids, coastlines, connecting roads and the glow of
neighbouring settlements are the clues. The public UI does not expose library
totals, so the reviewed catalogue can grow gradually.
Cloud-obscured, spacecraft-obstructed or motion-blurred frames are excluded from
fresh runs rather than counted as extra content. Runs balance different targets before revisiting one, never
reuse a photograph within a run, and share a reproducible seed in challenges.

Play 10, 25, 50 or all photos, with multiple choice or EN/DE typed place names.
Short mixed runs include metro and regional views; each question labels its
target scale, and all four options use that same scale. Overlapping areas cannot
compete as answers. Country-wide or statewide labels are not inferred from a
close-up city photo. Cross-border regions do not count as finding one specific
country in the CountryDex. Previously created duels retain their original
catalogue and question sequence; new Adastra duels use a versioned seed.
The expanded pool includes additional European, African, Asian and Oceanian
cities, coastal urban corridors, peninsulas, river valleys and cross-border
regions. Original city-only, metropolitan-v2 and expanded-v3 duels use frozen
photo-ID snapshots; the active catalogue is used for fresh runs and new v4 duels.
Retired photos and their target records remain archived for already-published
duels, but are not eligible as questions or answer options in new runs.
There is no timer. Each optional hint removes 25% of the original round's base
points; Easy includes a free regional hint. The viewer supports zoom, native
touch scrolling and mouse panning, plus keyboard controls. The answer reveals
the photo's source record, date, target and geographic explanation.

Images are served locally from `public/images/adastra/`, unchanged from their
reviewed NASA/JSC sources. `src/data/adastra-catalog.json` retains each source
record and attribution. Image courtesy of the Earth Science and Remote Sensing
Unit, NASA Johnson Space Center. See the [NASA/JSC image conditions](https://eol.jsc.nasa.gov/FAQ/)
and [NASA media guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/).
No endorsement by NASA is implied. The import utility
`scripts/import-adastra-photos.mjs` accepts a manually reviewed candidate JSON
and a temporary contact-sheet directory; `--append` preserves existing records
and checks additions against their image hashes. It rejects duplicate image bytes,
unapproved hosts, inadequate resolutions and visually excluded frames. Its
returned catalogue is reviewed before being applied to the repository. Review
new frames at full resolution as well as on contact sheets: small previews can
hide motion blur in the road and street-light patterns.

On publication, the additive community-reward migration resolves the matching
signed-in submission's account, grants **Game Creator** once and creates one
in-app publication notification. These are account-owned, not derived from
local XP or a display-name check in the browser. Notification reads require the
owner's authenticated session. Offline localhost preview has no production DB
connection and does not grant rewards or send notifications.

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build (Vercel-ready)
npm run lint
npm run test       # unit tests: rules, generators, data, server
```

## Data

`src/data/countries.json` is built from the public [mledoze/countries](https://github.com/mledoze/countries)
dataset (names incl. German, capitals, borders, area, ISO codes) merged with World Bank
population and GDP. Each country has a difficulty tier (1 = well-known … 4 = obscure)
driving the easy/medium/hard pools. Map geometry is Natural Earth TopoJSON
(`world-atlas`) served from `public/geo/`; flags are local SVGs (`flag-icons`) in
`public/flags/`.

## Architecture notes

- **Languages:** a light context in `src/i18n/`. German pages for the home page
  and every game have their own addresses under `/de`, so search engines find
  them. All other pages are sent in English; on a first visit they follow the
  browser's language and after that the visitor's choice. A small start script
  keeps the English words hidden until the German ones are there
  (`src/i18n/first-paint.ts`).
- **State:** Zustand (`src/store/`) with `persist` for settings, progress and the
  country collection. Scores are kept on the device first and sent to the server
  when signed in, also later if the connection was lost (`src/lib/score-outbox.ts`).
- **Leaderboard:** every signed-in run gets a start token from the server. Scores
  are checked against the rules of the game and the time that really passed.
- **Bundle:** every game is its own chunk (`src/app/play/[game]/page.tsx`). Shared
  modules must not import a game's data; `src/lib/dex-state.ts` exists for that reason.

## Deploying to Vercel

Standard Next.js app — import the repo into Vercel and deploy. The app works
without a database. To enable accounts and the online leaderboard, configure a
Postgres connection (`DATABASE_URL` or a supported Vercel Postgres variable)
and a strong `AUTH_SECRET`. The optional admin reset endpoint additionally
requires `ADMIN_RESET_TOKEN`; send it as a Bearer token in the `Authorization`
header, never in the URL.
