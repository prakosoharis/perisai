# Perisai demo

A demo of a premium driver and security service in Kuala Lumpur: a client app, a crew app and an ops dashboard sharing one live backend. **Sample data only.** It must not be used with real clients before a partnership deal and a production security review.

Read in this order:

1. [`SPEC.md`](SPEC.md): what the product does and every business rule.
2. [`CLAUDE.md`](CLAUDE.md): stack, structure, non-negotiables and milestones.
3. [`design/`](design/): screenshots and mockup source for every screen.
4. [`docs/decisions.md`](docs/decisions.md): answers to open questions and choices made while building.

## Structure

| Path | What |
|---|---|
| `apps/ops` | Next.js dashboard (Perisai Ops) and the API at `/api/v1` for both phones |
| `apps/client` | Perisai client app (Expo) |
| `apps/crew` | Perisai Crew app (Expo) |
| `packages/db` | Drizzle schema, SQL migrations, demo seed |
| `packages/rules` | Access rules (who sees what, route unlock at T-2h), with unit tests |
| `packages/shared` | Types, API client, formatting (RM, Kuala Lumpur time), UI strings |
| `packages/ui` | React Native components, design tokens, sign-in, polling hook |
| `packages/config` | Brand config (`brand.json`) and the shared Expo app config |

## Requirements

- Node 22.13 or later (built with Node 26)
- pnpm 12: `npm install -g pnpm`
- Docker Desktop (runs the local Postgres)

## Run it locally

```bash
pnpm install
cp .env.example .env    # then set AUTH_SECRET and DEMO_PASSWORD
pnpm db:up              # Postgres 18 in Docker on 127.0.0.1:5432 (compose.yaml)
pnpm db:migrate
pnpm db:seed
pnpm dev:ops            # http://localhost:3000
```

The default `DATABASE_URL` points at the Docker Postgres, so no Neon account is needed for local work. `pnpm db:down` stops it and keeps the data; `docker compose down -v` deletes the data too.

`pnpm db:migrate` and `pnpm db:seed` only ever touch the database in `DATABASE_URL`, and refuse to run if it is a Neon URL. Neon has its own commands (see the deploy section), so a local reset can never wipe the demo database by accident.

Run `pnpm db:seed` again at any time to restore the demo day. It places every job relative to today in Kuala Lumpur, and the statuses show the day as the design does, around 14:20.

## Demo accounts

Every account uses the password in `DEMO_PASSWORD`.

| App | Email | Who |
|---|---|---|
| Ops dashboard | `aisyah@perisai.example` | Aisyah, ops lead |
| Client app | `sofia@perisai.example` | Sofia A. (booking J-0509) |
| Crew app | `hafiz@perisai.example` | Hafiz R. (J-0509, today 10:00 to 15:00) |
| Crew app | `daniel@perisai.example` | Daniel T. (J-0518, tonight) |
| Crew app | `nurul@perisai.example` | Nurul A. (school runs with children) |
| Crew app | `faizal@perisai.example` | Faizal A. (J-0520, tomorrow, route still locked) |

Every other seeded person also has `<firstname>@perisai.example`; the dashboard's Settings page lists them all. An account only signs in to its own app.

## Tests

```bash
pnpm typecheck
pnpm test
```

Tests run against an in-memory Postgres (PGlite), so they need no network, Docker or database. The API tests cover sign-in, role scoping, blocked access with logging, the T-2h route unlock, children's details, hidden client names and phone masking.

## Deploy the API and dashboard (Vercel + Neon)

Live: https://perisai-rho-lime.vercel.app (health check: `/api/v1/health`).

How the project is set up:

- **Neon** project in AWS Asia Pacific (Singapore), Postgres 18.
- **Vercel** project `perisai` with **Root Directory** `apps/ops`, Node 26.x, functions in Singapore (`sin1`, set in the project settings; `apps/ops/vercel.json` says the same for Git deploys).
- Environment variables (Production and Preview): `DATABASE_URL` (Neon **pooled**, host ends in `-pooler`), `DATABASE_URL_UNPOOLED` (Neon direct), `AUTH_SECRET` (its own value, not the local one), `DEMO_PASSWORD`, and `ENABLE_EXPERIMENTAL_COREPACK=1` so Vercel uses the pnpm version in `package.json`.

Deploy from the repo root (the root is linked to the project in `.vercel/`):

```bash
npx vercel deploy --prod
```

`.vercelignore` keeps `.env` and other local files out of the upload; the CLI does not read `.gitignore`.

Database changes go to Neon from your Mac, with the Neon **direct** connection string in `NEON_DATABASE_URL` in `.env`:

```bash
pnpm db:migrate:neon
pnpm db:seed:neon
```

Both print the target host first. `db:seed:neon` resets the demo on Neon; run it on the morning of a demo, because the seed places every job relative to today.

## Mobile apps (Expo / EAS)

Both apps use development builds (not Expo Go), because background location, push and maps need native code. All the native modules for later milestones are already in the first build, so milestones 2 to 7 should need no new builds (exceptions below).

The EAS projects are `@kangkoreng/perisai` and `@kangkoreng/perisai-crew` on expo.dev; their ids are in each `app.config.ts`. Sign in once with `npx eas-cli login`.

- **iPhone:** register it once with `npx eas-cli device:create` (open the link on the iPhone and install the profile), then turn on Settings > Privacy & Security > Developer Mode.
- **Build:** `npx eas-cli build --profile development --platform all` in each app folder. The first iOS build asks for your Apple ID. EAS creates the certificates and profiles.
- **Run:** install the builds from the links EAS prints, start Metro with `pnpm dev:client` or `pnpm dev:crew` on the same Wi‑Fi, and open the app.
- **API URL:** builds get `EXPO_PUBLIC_API_URL` from `eas.json` (the live Vercel URL). When Metro on your Mac serves the app, the value in `.env` wins: a LAN address such as `http://192.168.1.10:3000` for the local API, or the Vercel URL to use the live API.

Two kinds of build:

- **preview** (for the demo and testers): the JavaScript is inside the app and it talks to the live API, so it runs on any phone on any network, with no Mac or Metro. Android gets an APK that installs from the EAS link on any device; an iPhone must be registered first (or use TestFlight).
  ```bash
  npx eas-cli build --profile preview --platform android   # in apps/client and in apps/crew
  ```
- **development** (for building features): a dev client that loads the code from Metro on your Mac, so changes show up at once. Phone and Mac on the same Wi‑Fi.

Code changes reach installed preview builds without a new build, through EAS Update, as long as the native fingerprint is unchanged: no new native module, and no edit to `packages/config/expo.cjs`, `app.config.ts` or other native settings (EAS counts the config files themselves, even when the built app would be the same). Check before publishing with `npx eas-cli fingerprint:compare --build-id <id>`.

```bash
npx eas-cli update --channel preview --message "what changed"   # in each app folder
```

### Web preview (easiest for testers)

Both apps also run in a browser: the same React Native code through react-native-web, no install and no account. Share **https://perisai-rho-lime.vercel.app/try**; laptops show each app in a phone frame, phones open it full screen.

| App | Web preview |
|---|---|
| Perisai | https://perisai-client-web.vercel.app |
| Perisai Crew | https://perisai-crew-web.vercel.app |

Each site forwards `/api` and `/sample-photos` to the dashboard's server, so it uses the same live data as the phones. Handover photos use the browser's camera on a phone and a file picker on a laptop. Background location and push notifications need the installed apps.

Publish a new web preview after code changes (Vercel CLI signed in to the team):

```bash
node scripts/deploy-web.mjs client
node scripts/deploy-web.mjs crew
```

### Quick try in Expo Go (limited)

For a quick look on any phone without installing the app, open it in **Expo Go** (free in the App Store and Play Store; it must support SDK 58). Scan with the iPhone camera, or with the scanner inside Expo Go on Android:

| App | QR | Link |
|---|---|---|
| Perisai | [docs/expo-go/perisai-client.png](docs/expo-go/perisai-client.png) | `exp://u.expo.dev/666f3c21-fd0f-4d09-ba11-658f650f5558?channel-name=expo-go` |
| Perisai Crew | [docs/expo-go/perisai-crew.png](docs/expo-go/perisai-crew.png) | `exp://u.expo.dev/8148b33f-e7a4-403f-bb3a-1902c0333429?channel-name=expo-go` |

These always open the latest update on the `expo-go` channel, against the live API. Limits: no background location, no push notifications on Android, Expo Go's icon and name instead of the app's own, and Expo Go may ask you to sign in to an Expo account that can see the project. The app shows a note on its server card when it runs in Expo Go. For the demo, use the preview builds.

Publish a new Expo Go update after code changes (in each app folder):

```bash
EXPO_GO_UPDATE=1 EXPO_PUBLIC_API_URL=https://perisai-rho-lime.vercel.app npx eas-cli update --branch expo-go --environment preview --message "what changed"
```

`EXPO_GO_UPDATE=1` gives the update Expo Go's runtime (`exposdk:58.0.0`) instead of the build fingerprint, so it never reaches the installed builds.

Settings that are baked into the native build, so changing them later means a new build:

- `GOOGLE_MAPS_ANDROID_API_KEY`: Android maps (used from milestone 5)
- `GOOGLE_SERVICES_JSON_CLIENT` / `GOOGLE_SERVICES_JSON_CREW`: path to each app's Firebase `google-services.json`, for Android push (milestone 6)

## Branding

Edit `packages/config/brand.json`: company name, wordmark, logo path, colours, licence text, currency, sample rates. App icons are in `apps/*/assets/` (placeholders until milestone 8).
