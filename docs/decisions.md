# Decisions

Answers to the open questions from the handoff review (agreed 26 Dec 2026). SPEC.md still wins on product behaviour.

| # | Question | Decision |
|---|---|---|
| 1 | Project root | The monorepo lives at the repo root; `SPEC.md`, `CLAUDE.md` and `design/` were moved up from the handoff folder. |
| 2 | Demo dates | The seed places every job relative to **today in Kuala Lumpur** each time it runs (and on Reset demo). Statuses show the day as the dashboard design does, around 14:20. |
| 3 | Crew count | 18 crew: the 10 named in CLAUDE.md plus 8 more, so the dashboard reads "11 of 18 on duty". |
| 4 | App identifiers | `my.perisai.client` and `my.perisai.crew` (iOS bundle id and Android package). |
| 5 | Children's details and ops | Hidden from ops by default. Ops can open them on purpose; every open is logged (`children_reveal`). |
| 6 | Hidden client names | Ops sees the alias (e.g. "VIP-07"). Ops can reveal the full name on purpose; every reveal is logged (`client_name_reveal`). |
| 7 | Settings page | "Settings" sits at the bottom of the dashboard sidebar and carries the "Sample data" note. |
| 8 | Crew screen label | "Crew ID P-0231" instead of "Officer P-0231". |
| 9 | Node version | Node 26 is supported by Expo SDK 58, so no change was needed. pnpm 12 is installed globally with npm. |
| 10 | Android push | Needs a Firebase project (FCM). Planned for milestone 6; see README for the env var that wires it in. |

## Smaller choices made while building milestone 1

- **Client names.** All views show the display name ("Sofia A.", "Tan Holdings"). The full legal name is only shown to ops on a logged reveal.
- **Route lock.** Applies to crew only. A child's school counts as a location, so crew see it only once the route unlocks; children's names are visible to the assigned crew member at all times.
- **Lists vs. detail.** Job lists never contain full addresses for crew or ops, so polling a list writes no log lines. Opening one job with addresses writes one `address_view` line per person and job per 30 minutes.
- **Blocked attempts** return HTTP 403 with a clear message (useful in the demo) and write a `blocked` line.
- **Sessions.** Random tokens; only an HMAC (keyed with `AUTH_SECRET`) is stored. Phones stay signed in for 30 days, the dashboard for 7. Reset demo keeps user ids stable, so phones stay signed in after a reset.
- **Brand config** lives in `packages/config/brand.json` (read by the dashboard, both apps and the Expo app configs).
- **Rates** were adjusted so the client estimates match the design samples (e.g. private driver RM 80/h, single trip RM 180).
- **Local database.** Postgres 18 in Docker (`compose.yaml`, `pnpm db:up`), the same major version as Neon. `createDb` uses node-postgres for it and Neon's serverless driver for `*.neon.tech` hosts. Tests use PGlite in memory so they need no Docker.
- **Neon URL kept apart.** The CLI targets Neon only with `--neon` (`pnpm db:migrate:neon`, `pnpm db:seed:neon`), reading `NEON_DATABASE_URL`. Without `--neon` it reads only `DATABASE_URL` and refuses a Neon host, so a plain `pnpm db:seed` can never reset the demo database, whatever else is in `.env`.

## Milestone 2: booking flow (defaults agreed with the owner)

| # | Topic | Choice |
|---|---|---|
| 1 | Booking window | First start at least 60 minutes from now, at most 60 days ahead. |
| 2 | Single trip | Blocks the crew member for 2 hours (no routing yet); they are free again after that. |
| 3 | Repeat plan | Default 4 weeks, 1 to 8 weeks. One job per time slot per chosen day; priced per service day ("Monthly plan, 20 days"). |
| 4 | Services | Every service, mode and rider can be booked. Close protection is still assigned by ops (milestone 3). Secure escort needs 2 crew. |
| 5 | Payment | None at booking. Invoice and mocked FPX come at the end of the trip (milestone 7). |
| 6 | Status | A new booking is `requested` and its jobs `needs_crew` until ops assigns crew (milestone 3). |

- **Prices.** The app shows a live estimate with the same `estimateBooking` the server uses, from the rates in the ops settings. The server always recomputes the price and ignores any price an app sends.
- **Double taps.** The app sends a random `requestId`; the same id again returns the first booking (HTTP 200) instead of a copy.
- **Addresses.** A saved place (Home, Office, School) in one tap, or a typed address with an area from a fixed list (`packages/config/src/areas.ts`). The area is what crew see before the route unlocks, and its centre is the map position of a typed address (there is no geocoding without a Google key).
- **Job codes** come from a Postgres sequence (`job_code_seq`); the seed moves it past the seeded jobs, so new bookings continue at J-0521 after every Reset demo.
- **Pickers in JavaScript.** Date and time pickers are drawn in the app's own style instead of a native picker module, so the milestone ships to installed builds through EAS Update without a new build.
- **Dashboard.** The Today page refreshes every 5 seconds and shows a "New requests" panel (bookings of any date waiting for crew). Its jobs table shows today and tomorrow; the full bookings view is milestone 3.

## Milestone 3: ops dashboard and assignment (defaults agreed with the owner)

| # | Topic | Choice |
|---|---|---|
| 1 | Repeat plans | Assigning one person puts them on every later job of the series they are free for (children keep the same crew); days they cannot take stay "needs crew". Undo takes them off the same jobs. |
| 2 | Duty roster | For a job today only crew on duty are matched; for later days everyone is. |
| 3 | Live map | Its place is kept on the Today page; the map itself comes with live location (milestone 5). |
| 4 | Header buttons | "Export report" comes with the access log work (milestone 8); bookings are made by clients, so there is no "New booking" button. |
| 5 | Revenue today | The sum of today's job prices (sample rates). Invoices come in milestone 7. |
| 6 | Crew response | An assignment by ops stands; crew do not accept or decline (as in the original plan). |

- **Match score** (`packages/rules/src/matching.ts`): hard rules first (qualified for the service, not busy with a 30-minute travel buffer, at least 8 hours of rest, cleared for children, female officer when asked); then 100 points: language 25, distance 25, rest 15, free time around the job 10, dress code 10, preferred by the client or already driving the children 15.
- **Distance** is measured from the end of the person's previous job that day, else from home, and scored relative to the nearest candidate, so a pickup far away (the airport) does not lower everyone's match.
- **Assigning** checks every rule again inside one transaction that locks the booking's jobs, so two dashboards cannot fill the same seat. A job is "scheduled" once it has all its crew, and the booking "confirmed" once none of its jobs waits for crew. Crew pay is hours times the crew rate in the settings.
- **New requests** from milestone 2 are now part of the Needs crew panel: one line per booking in the queue, with a "New" badge for 15 minutes.

## Milestone 4: crew app (defaults agreed with the owner)

| # | Topic | Choice |
|---|---|---|
| 1 | Odometer | Typed by crew; the dashboard photo is the proof (no reading from the photo). |
| 2 | Car handover | Required for a private driver (the client's own car) and for any job that names a vehicle; other jobs skip it. |
| 3 | Job flow | On my way (from T-2h) -> arrived -> car handover (6 photos) -> on duty -> complete. Without a handover, checking in with the client starts the job. The server enforces the order. |
| 4 | Keeping photos | The app says photos stay on the job record for 90 days; automatic deletion is not built for the demo. |
| 5 | Existing marks | Shown to the client; a client "confirm" button is not built yet. |
| 6 | Photos for ops | Ops may open them through the API; a job detail page in the dashboard can follow. |

- **Private photos.** Handover photos go to a private Vercel Blob store and are served only through `GET /api/v1/jobs/{code}/photos/{slot}` after an access check (assigned crew, the booking client, ops); anyone else gets 403 and a `blocked` log line. Each photo gets a new storage name, so a retake never serves a cached old file.
- **Photo size.** The crew app shrinks each photo to 1600 px on the long side (about 300 KB) with `expo-image-manipulator` before upload, which keeps uploads fast on mobile data and well under Vercel's 4.5 MB request limit. The server accepts JPEG or PNG up to 4 MB, checked by the file's first bytes.
- **Time and GPS stamp.** Each photo carries the time it was taken and, when location is allowed, the phone's position.
- **Sample photos.** Seeded jobs that are under way show six sample drawings (marked "Sample photo") from `apps/ops/public/sample-photos`, so the demo opens on a day in progress. They are not real photos, so they are served as static files.
- **Duty status.** Crew go on or off duty from the app header; going off duty ends the shift, which starts the rest period the match score checks.
- **SOS button** is on the job screen as designed; until milestone 6 it explains that SOS is not connected yet.


## Milestone 5: live location (defaults agreed with the owner)

| # | Topic | Choice |
|---|---|---|
| 1 | Maps | Leaflet with OpenStreetMap tiles everywhere: the client app (an Expo DOM component, so a WebView in the apps and a page element on the web), the dashboard and the share page. Agreed with the owner instead of react-native-maps: one map for apps, web preview and dashboard, and no Google Maps key or billing. |
| 2 | Crew location | Every ~10 s or 25 m while the crew member is on duty and has a job under way; also with the phone locked in the Android build (foreground service with a notification). Expo Go and the web preview send only while open. It stops when no job is live. |
| 3 | Demo simulator | Ops presses "Simulate J-…" on the Today page; the crew marker drives the job's route in 3 minutes. Computed on every read from the start time, so nothing runs in the background. |
| 4 | ETA | Straight-line distance x 1.3 at 30 km/h; the route is drawn as straight lines between stops (road routing needs a paid service). |
| 5 | Share-trip link | A random token per job; the page shows the crew member's first name, the status, the live position and the next area with an ETA, without addresses, phone numbers or the client's name. It works until an hour after the trip; each viewer is logged as `live_view` once per 30 minutes. |

- **Who sees a position:** ops for all crew on duty; the client only for crew on their own job and only while it is under way; a share link only for its job. Anyone else gets 403 and a `blocked` log line.
- **Seeded jobs under way** start with a last known position part way along the first leg, so the maps are not empty when the demo opens.

## Milestone 6: SOS and notices (defaults agreed with the owner)

| # | Topic | Choice |
|---|---|---|
| 1 | Push | No Firebase for now: notices (job assigned, crew on the way or arrived, SOS acknowledged or closed, backup needed) are stored on the server and shown as a banner in the apps, which poll every 5 s. Works in the APKs, Expo Go and the web preview while the app is open. Real push (Expo push with Firebase for Android) can be sent from `apps/ops/src/server/notify.ts` later; it needs a new build of both apps. |
| 2 | Crew SOS | One tap sends it (no confirmation: seconds count), with the phone's last position. Crew can cancel a mistaken press until ops acknowledges. The crew app keeps sharing its location while an SOS is open, with or without a job. |
| 3 | Client emergency | One confirmation first, then the same flow, only on the client's own trip under way. |
| 4 | No audio | The design says "live location and audio"; real calls and audio are out of scope for the demo (SPEC section 10), so the banner says the live location is shared. |
| 5 | Backup | On "Acknowledge and send backup", the two nearest crew who are on duty and free go as backup (they get a notice; no job is created). |
| 6 | Crew SOS and clients | A crew SOS is not shown to the client, to avoid alarm; clients see only the emergency they raised. |

- **Dashboard:** a red banner on every dashboard page (amber once acknowledged, with the backup team and Resolve), a short alarm sound for each new SOS (once the page has been clicked), a red marker on the live map, an SOS chip and filter in the jobs table. The dashboard now refreshes every 5 s on every page.
