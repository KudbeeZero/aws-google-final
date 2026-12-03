# CloudMaster: AWS CLF-C02 Study Companion

An interactive study app for the AWS Certified Cloud Practitioner (CLF-C02) exam, with an AI tutor (Professor Cloud), a War Room of six pillar agents, spaced repetition, a pass-confidence forecast, audio lessons and gamified practice. It runs as a web app (React + Express) and has a Capacitor iOS shell for the App Store.

Status and plans live in [ROADMAP.md](ROADMAP.md). Rules for AI coding agents working in this repo live in [AGENTS.md](AGENTS.md).

## Project status (2026-12-03)

Runs fully on a developer laptop; **the backend is not deployed and nothing is submitted to the App Store** (Cloudflare Pages publishes the front end only, so AI and labs do not work there). Built and verified locally: the study app, AI tutor with grounded answers, sandbox labs, Professor Cloud Missions with a Live Box view of the sandbox, Daily Run and sound/haptics, honest readiness forecast, in-app account deletion, legal pages, anonymous analytics, a Pro subscription scaffold (off by default) and a content quality gate. Blocked on owner actions (Apple Developer enrolment, a GCP project, legal and content review, key rotation); see "Owner actions" at the end of [ROADMAP.md](ROADMAP.md).

## Documentation map

| File | What it is |
| :--- | :--- |
| [ROADMAP.md](ROADMAP.md) | Single source of truth for status, next steps and every phase (A to H) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the app is built today (the one authority) |
| [docs/BOX_PLATFORM.md](docs/BOX_PLATFORM.md) | The sandbox platform plan, simulator limits, provider facts and cost rules |
| [AGENTS.md](AGENTS.md) | Welcome, standing rules and operating notes for AI coding agents |
| [CLAUDE.md](CLAUDE.md) | Start-and-stop routine for agent sessions |
| [vault/](vault/Home.md) | Obsidian vault: project memory, [NEXT](vault/NEXT.md) steps, owner decisions, the ten product ideas and one note per working session |
| [docs/HANDOFF.md](docs/HANDOFF.md) | What is on `main`, open work and the owner's waiting decisions |
| [docs/live-tests.md](docs/live-tests.md) | Tests against real Redis, QStash, the agent box and the explainer models; results; the owner's phone and Google sign-in checklist |
| [postman/](postman/) | API contract tests (Postman collection, run with Newman) |
| [docs/app-store/privacy-labels.md](docs/app-store/privacy-labels.md) | App Store privacy answers and manifest notes |
| [docs/content-review.md](docs/content-review.md) | Generated list of study items that need a human AWS fact-check |
| [docs/deploy-cloud-run.md](docs/deploy-cloud-run.md) | Runbook for deploying the backend to Cloud Run and Cloud SQL |
| [docs/app-store/listing.md](docs/app-store/listing.md) | App Store listing copy, age-rating answers, review notes and the pre-submit checklist |

## Legal pages

The server serves `/privacy`, `/terms` and `/support` (draft text in `src/services/legalPages.ts`, include the AWS non-affiliation disclaimer). Set `SUPPORT_EMAIL` and `LEGAL_ENTITY_NAME` in the environment; App Store Connect needs the public URLs.

## Product direction

CloudMaster is aiming for a premium, game-quality feel (the "App of the Week" bar): one fast core loop, motion, sound and haptics, a real design system, and iOS platform depth, while keeping every score honest. The full plan is **Phase G in [ROADMAP.md](ROADMAP.md)**. Dark mode: sun/moon button in the header or `Ctrl/Cmd+Shift+D`.

## Stack

- **Frontend:** React 19, Vite, Tailwind CSS, Recharts, motion
- **Backend:** Express (`server.ts`), all AI and third-party calls proxied through `/api/*` so keys stay server-side
- **AI:** Google Gemini (`GEMINI_MODEL`, default `gemini-3.5-flash-lite`, fallback `gemini-3.1-flash-lite`), ElevenLabs text-to-speech
- **Data:** PostgreSQL via Drizzle ORM (progress, chat, interviews, workforce memory), Firebase Auth + Firestore (sign-in, leaderboard, per-user checkpoints), `localStorage` for guest/offline mode
- **Native:** Capacitor iOS project in `ios/` (not yet built in Xcode)

## Run locally

**Prerequisites:** [Bun](https://bun.sh) (the repo uses `bun.lock`), Node.js 22+, and a local PostgreSQL.

1. Install dependencies: `bun install`
2. Copy `.env.example` to `.env` and fill it in (see below). `.env` is gitignored; never put real keys in `.env.example`.
3. Create a database and push the schema:
   - create a PostgreSQL database (for example `awsccp`) and set the `SQL_*` values
   - `npm run db:push`
4. Start the app: `npm run dev` (serves on `PORT`, default 3000)
5. Check `http://localhost:3000/api/health`: it should report `"database":"connected"` and `"aiConfigured":true`. Restart the dev server after changing `.env`.

### Environment variables

| Variable | Purpose |
| :--- | :--- |
| `GEMINI_API_KEY` | Gemini text and TTS (required for real AI answers) |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` | Optional model overrides (check ids against your key's model list) |
| `ELEVENLABS_API_KEY` (or `ELEVEN_LABS_API_KEY`) | ElevenLabs narration |
| `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` | PostgreSQL connection used by the app |
| `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` | Used only by drizzle-kit (`npm run db:push`) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared rate limits and quotas, the agent box lock and Live Box events. Needed to run more than one server |
| `UPSTASH_BOX_API_KEY`, `BOX_LAB_SNAPSHOT_ID` | Upstash Box sandbox labs (S3 Lab, IAM Linter, Template Doctor); build the snapshot with `npm run box:snapshot` |
| `UPSTASH_VECTOR_REST_URL`, `UPSTASH_VECTOR_REST_TOKEN` | Dense Upstash Vector index (built-in `text-embedding-3-small`): knowledge base that grounds the tutor; seed with `npm run kb:seed` |
| `UPSTASH_BLOB_TOKEN` | Private Blob bucket `cloudmaster-assets`: shared TTS/podcast audio cache (`audio-cache/`), local disk is the first tier |
| `MISSION_JOB_BASE_URL`, `QSTASH_TOKEN`, `QSTASH_*_SIGNING_KEY` | Optional. Queue mission grading through QStash; needs a public HTTPS backend. Without them, grading is inline |
| `INCEPTION_API_KEY`, `XAI_API_KEY` | Optional backup explainers for mission results |
| `AGENT_BOX_ID` | Optional. Professor Cloud's long-lived lab box (`npm run box:agent`); without it, Professor runs use throwaway boxes |
| `QUOTA_LABS_USER_DAILY`, `BOX_LAB_MAX_CONCURRENT` | Optional lab quota per signed-in user (default 15/day) and concurrent sandboxes per server (default 3) |
| `QUOTA_GEMINI_GUEST_DAILY`, `QUOTA_GEMINI_USER_DAILY`, `QUOTA_AUDIO_GUEST_DAILY`, `QUOTA_AUDIO_USER_DAILY` | Optional daily per-caller quotas for billable endpoints (defaults 40/300 and 20/100) |
| `ADMIN_UIDS` | Firebase uids allowed to read `/api/system-status/details` (empty = nobody) |
| `SUPPORT_EMAIL`, `LEGAL_ENTITY_NAME` | Contact and operator shown on `/privacy`, `/terms`, `/support` (set before store submission) |
| `PRO_GATING` (`on`), `QUOTA_GEMINI_FREE_DAILY`, `QUOTA_AUDIO_FREE_DAILY`, `QUOTA_LABS_FREE_DAILY` | Give free signed-in learners smaller quotas than Pro (off by default; defaults 100/30/3) |
| `REVENUECAT_WEBHOOK_SECRET` | Authorization value for `POST /api/webhooks/revenuecat` (grants and revokes Pro) |
| `VITE_PRO_ENABLED` | Show the Pro card, banner and paywall (build-time; off by default) |
| `VITE_ENABLE_SLOT_GAMES` | Re-enable the casino-style slot games (build-time; keep off for store builds) |
| `TRUST_PROXY_HOPS` | Reverse-proxy hops in front of the server (Cloud Run = 1, local = 0) |
| `PORT` | Server port (hosts set this automatically) |
| `CORS_ORIGINS` | Extra web origins allowed to call `/api` (native shells are always allowed) |
| `VITE_API_BASE_URL` | Backend URL for the native iOS build |

Firebase web config is in `firebase-applet-config.json`; add `localhost` and your production domain to Firebase Authorized Domains.

Without a database the app falls back to `localStorage`; without Firebase it falls back to a read-only Demo Mode.

## Scripts

| Script | What it does |
| :--- | :--- |
| `npm run dev` | Express + Vite dev server |
| `npm run lint` | TypeScript type check (`tsc --noEmit`) |
| `npm run build` / `npm start` | Production bundle (`dist/`) and run `dist/server.cjs` |
| `npm run smoke` | End-to-end API smoke test against a running server (`BASE_URL`, `SMOKE_AI=0` to skip billable AI calls) |
| `npm run dev:emulator` | Run the app with the Firebase Auth Emulator: real sign-in on localhost with no Google popup ("Local test account" button). Development only |
| `npm run firebase:login` | Log the Firebase CLI in (opens a browser; one time per machine) |
| `npm run firebase:auth` | Deploy the `auth` block in `firebase.json` (turns on Email/Password and Anonymous sign-in) |
| `npm run firebase:rules` | Deploy `firestore.rules` |
| `npm run session:brief` | Prints `vault/NEXT.md`, the newest session note and git state (also run by the Claude Code SessionStart hook) |
| `npm run session:note -- <slug>` | Creates today's session note in `vault/sessions/`, pre-filled from git |
| `npm run api:test` | Postman collection (`postman/`) with newman, Contract folder only; needs the app on port 3011 with `npm run dev:emulator` |
| `npm run api:test:live` | Postman "Live" folder: one real mission run in the agent box (owner's OK first); pass `--env-var idToken=<emulator token>` |
| `npm run redis:live-test` | Box lock and Live Box event list against real Upstash Redis with 6 processes; uses and removes `test:redislive:*` keys only |
| `npm run explainer:live-test` | One real Inception and one xAI mission explanation (2 small paid calls); `-- xai` for one provider |
| `npm run box:agent` | Create Professor Cloud's long-lived lab box once and print `AGENT_BOX_ID` (`-- --status` lists boxes, `-- --delete --yes` removes it) |
| `npm run box:snapshot` | Build the Upstash Box lab snapshot (cfn-lint, parliament, moto, AWS CLI) and print its id |
| `npm run kb:seed` | Embed the app's verified study content into the Upstash Vector `kb` namespace (idempotent) |
| `npm run store:shots` | App Store screenshots (1290 x 2796, light and dark) into git-ignored `store-assets/`; needs the dev server and `npx playwright install chromium` |
| `npm run ai:guard-test` | Offline self-test (25 checks) of the Gemini input guardrails in `src/services/aiGuard.ts` |
| `npm run boss:test` | Offline self-test (20 checks) of the Boss Fight rules in `src/services/bossFight.ts` |
| `npm run daily:test` | Offline self-test of the Daily Run queue, daily themes and the calibration fix |
| `npm run check` | Lint, every offline self-test, content audit and production build; run before pushing |
| `npm run cards:test` | Offline self-test (23 checks) of custom flashcard ownership |
| `npm run test:rules` | Firestore security rules tests in a throwaway local emulator (needs Java 21+) |
| `npm run test:browser` | The browser tests in `tests/smoke` (needs `npm run dev:emulator` running; set `BASE_URL`) |
| `node tests/smoke/systemStatus.mjs` | Browser test of System Status (needs `npm run dev:emulator` running; set `BASE_URL`) |
| `node tests/smoke/signout.mjs` | Browser test of sign-out (needs `npm run dev:emulator` running; set `BASE_URL`) |
| `npm run test` | Unit tests (vitest) in `tests/unit` |
| `npm run content:factcheck` | Check flagged study items against AWS docs with DeepSeek web search (`DEEPSEEK_API_KEY`); `--limit N`, `--ids`, `--all` |
| `npm run content:audit` | Validate all study content (`-- --write` regenerates `docs/content-review.md`; `-- --self-test` proves the audit catches defects) |
| `npm run metrics [days]` | Anonymous D1/D7 retention and funnel from the `app_events` table |
| `npm run db:generate` | Generate SQL migrations in `drizzle/` from `src/db/schema.ts` |
| `npm run db:migrate` | Apply `drizzle/` migrations (production path; the image runs the bundled `node dist/migrate.cjs`) |
| `npm run db:push` | Push the schema straight to PostgreSQL (local development only; never production) |
| `npm run cap:sync` | Build the web app and sync it into the iOS project |
| `npm run cap:assets` | Generate iOS icons and splash screens |

## Dependencies and lockfile

Use **`bun.lock` only**. Cloudflare Pages runs a frozen bun install, so after changing `package.json` run `bun install --lockfile-only` and commit `bun.lock`. Do not commit `package-lock.json`. Verify with `bun install --frozen-lockfile && bun run build`.

## Deploy

- **Web (Cloudflare Pages):** builds on every push and PR. It must pass before merging.
- **Backend:** a `Dockerfile` (bun build, Node runtime, reads `PORT`, healthcheck) and `.github/workflows/ci.yml` (lint, build, content audit, container build and smoke) are ready; the step-by-step Cloud Run + Cloud SQL runbook is [docs/deploy-cloud-run.md](docs/deploy-cloud-run.md). Not deployed yet.
- **iOS:** see Phase C of the roadmap. Account deletion, a privacy policy and terms exist; it still needs an Apple Developer account, Sign in with Apple and a Mac build before App Store review.

## Contributing

Work happens in draft pull requests; nothing is merged without explicit approval. See [AGENTS.md](AGENTS.md) for the full workflow and the operating notes.
