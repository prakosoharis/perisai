# CLAUDE.md: Perisai demo app

Read `SPEC.md` first. It holds every product decision. If something in this file and SPEC.md disagree, SPEC.md wins on product behaviour; this file wins on how to build.

## Language

- Always answer and explain to the owner in Bahasa Indonesia (chat replies, summaries, questions, run instructions and checklists).
- Keep everything that goes into the repo or the apps in English: code, comments, identifiers, commit messages, docs in the repo, and all text shown in the apps and the dashboard.

## Goal

A working demo of a mature system: two mobile apps on real phones and a web dashboard on a laptop, sharing one live backend. Shown to a potential business partner. Sample data only. Quality bar: it must feel like a finished product on iOS and Android, and the live flow in SPEC.md section 8 must work end to end.

## What to build

| App | Platform | Who uses it |
|---|---|---|
| Perisai | iOS and Android mobile app | Clients |
| Perisai Crew | iOS and Android mobile app (separate app, own icon) | Drivers and security officers |
| Perisai Ops | Web dashboard (laptop, responsive) plus the API for both mobile apps | Operations team and the owner |

## Stack

- Monorepo with pnpm workspaces and Turborepo, TypeScript everywhere
- Mobile apps: Expo (React Native) with Expo Router
- Ops dashboard and API: Next.js (App Router) on Vercel; the mobile apps call its API routes
- Database: Postgres on Neon with Drizzle ORM and migrations
- Auth: token-based sessions with three roles (client, ops, crew); seeded demo accounts
- Live updates: polling every 3 to 5 seconds is fine for the demo; keep it behind one small hook per app so it can become SSE or a realtime service later
- Maps: react-native-maps in the mobile apps, Leaflet with OpenStreetMap tiles in the dashboard
- Crew location: expo-location, with background updates in the crew app (needs a development build, not Expo Go)
- Photos: expo-camera or expo-image-picker; stored in Vercel Blob
- Push notifications: expo-notifications (job assigned, driver arriving, SOS acknowledged)
- PDF invoices: generated on the server, opened in the client app

If a choice here does not fit, propose the change before making it.

## Structure

- `apps/client`: Perisai client app (Expo)
- `apps/crew`: Perisai Crew app (Expo)
- `apps/ops`: Next.js dashboard and API routes
- `packages/db`: schema, migrations, seed
- `packages/rules`: booking modes, rider rules, match score, route unlock (pure functions with unit tests, used by the API)
- `packages/shared`: types, API client, formatting (RM, dates in Asia/Kuala_Lumpur)
- `packages/ui`: shared React Native components and design tokens
- `packages/config`: brand config (name, logo, colours, licence text, currency, rates)

## Non-negotiables

- Enforce access in the API, not only in the apps. Crew can read only their own jobs; the route unlocks at T-2h; children's details only for the assigned crew member. Write tests for these rules.
- Log to an `access_log` table: address views, invoice downloads, exports, blocked attempts.
- Mask phone numbers in every view.
- Never use the words military, army, soldier or ex-military.
- No star ratings shown on crew profiles. Asking the client to rate a finished trip is fine; the result is internal.
- Every number in the seed is sample data; keep a visible "Sample data" note in the ops settings page, not on client screens.
- An ops action "Reset demo" restores the seed so the demo can be run again.
- Secrets only in environment variables; demo accounts and passwords in `.env.example` and the README, never in code.

## Seed

Use the people and jobs from the design files: client Sofia A.; ops lead Aisyah; crew Hafiz R., Kumar S., Daniel T., Siti N., Azlan M., Nurul A., Rahman K., Lee W., Faizal A., Ravi K.; the seven jobs on the dashboard design.

## Milestones (finish, test and commit each before the next)

1. Monorepo setup, database schema, seed, auth for the three roles, API skeleton, brand config, deploy the API and dashboard shell to Vercel, and first development builds of both mobile apps on an iPhone and an Android phone.
2. Client app: login, booking flow (service, mode, rider, details, estimate), creates a booking through the API.
3. Ops dashboard: today view, KPIs, jobs table, assign with top 3 matches.
4. Crew app: login, job card, route lock, checklist, car handover with the camera, status updates.
5. Live location: crew background location plus a route simulator for the demo; client live trip map and ops live map; share-trip link for family (a simple web page).
6. SOS end to end from the crew and client apps, acknowledge on the dashboard, push notifications.
7. Meet your driver screen, invoice PDF, mocked FPX payment, trip rating, preferred driver.
8. Access log and data protection panel, Reset demo, app icons and splash screens, demo builds for the phones.

## Getting the apps onto the demo phones

The demo must work on both an iPhone and an Android phone.

- Set up the Expo project and development builds for both platforms in milestone 1, so platform problems show up early.
- Android: an EAS internal build (APK) installs directly on the phone.
- iPhone: the owner has an Apple Developer Program membership. Install with EAS internal distribution (each iPhone registered) or TestFlight.
- Do not rely on Expo Go for the demo: background location and push notifications need a development or internal build.
- From milestone 4 on, test every milestone on one real iPhone and one real Android phone.
- Maps: Android needs a Google Maps API key in the app config; iOS uses Apple Maps.
- The free Expo plan has a monthly build quota. Use development builds and Expo Update for code changes instead of a new build each time.

## Design

Match the files in `design/`. Fonts: Inter (body) and Space Grotesk (headings). Phone colours: background #0E1620, surface #131D29, border #243243, text #F2EFE8, muted #A9B3BF, brass #D2A657, green #4CC38A, SOS red #C62F25. Dashboard: background #F5F3EF, white cards, border #E3DED5, text #121A23, muted #5B6672, sidebar #0E1620. Touch targets at least 44 px; text contrast at least 4.5:1; respect the phone's safe areas and dynamic text size.
