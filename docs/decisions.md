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
- **Neon URL kept apart.** The CLI targets Neon only with `--neon` (`pnpm db:migrate:neon`, `pnpm db:seed:neon`), reading `NEON_DATABASE_URL`. A plain `pnpm db:seed` resets only the local database.
