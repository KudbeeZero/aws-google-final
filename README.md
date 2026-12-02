# CloudMaster: AWS CLF-C02 Study Companion

An interactive study app for the AWS Certified Cloud Practitioner (CLF-C02) exam, with an AI tutor (Professor Cloud), a swarm of specialist AI agents, spaced repetition, a pass-confidence forecast, audio lessons and gamified practice. It runs as a web app (React + Express) and has a Capacitor iOS shell for the App Store.

Status and plans live in [ROADMAP.md](ROADMAP.md). Rules for AI coding agents working in this repo live in [AGENTS.md](AGENTS.md).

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
| `UPSTASH_BOX_API_KEY`, `BOX_LAB_SNAPSHOT_ID` | Upstash Box sandbox labs (S3 Lab, IAM Linter, Template Doctor); build the snapshot with `npm run box:snapshot` |
| `UPSTASH_VECTOR_REST_URL`, `UPSTASH_VECTOR_REST_TOKEN` | Dense Upstash Vector index (built-in `text-embedding-3-small`): knowledge base that grounds the tutor; seed with `npm run kb:seed` |
| `UPSTASH_BLOB_TOKEN` | Private Blob bucket `cloudmaster-assets`: shared TTS/podcast audio cache (`audio-cache/`), local disk is the first tier |
| `QUOTA_LABS_USER_DAILY`, `BOX_LAB_MAX_CONCURRENT` | Optional lab quota per signed-in user (default 15/day) and concurrent sandboxes per server (default 3) |
| `UPSTASH_BLOB_TOKEN` | Upstash Blob bucket token (server-side only; `src/lib/blob.ts`) |
| `QUOTA_GEMINI_GUEST_DAILY`, `QUOTA_GEMINI_USER_DAILY`, `QUOTA_AUDIO_GUEST_DAILY`, `QUOTA_AUDIO_USER_DAILY` | Optional daily per-caller quotas for billable endpoints (defaults 40/300 and 20/100) |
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
| `npm run box:snapshot` | Build the Upstash Box lab snapshot (cfn-lint, parliament, moto, AWS CLI) and print its id |
| `npm run kb:seed` | Embed the app's verified study content into the Upstash Vector `kb` namespace (idempotent) |
| `npm run db:push` | Push the Drizzle schema to PostgreSQL |
| `npm run cap:sync` | Build the web app and sync it into the iOS project |
| `npm run cap:assets` | Generate iOS icons and splash screens |

## Dependencies and lockfile

Use **`bun.lock` only**. Cloudflare Pages runs a frozen bun install, so after changing `package.json` run `bun install --lockfile-only` and commit `bun.lock`. Do not commit `package-lock.json`. Verify with `bun install --frozen-lockfile && bun run build`.

## Deploy

- **Web (Cloudflare Pages):** builds on every push and PR. It must pass before merging.
- **Backend:** a `Dockerfile` (bun build, Node runtime, reads `PORT`) is provided for Cloud Run. It has not been built or deployed yet.
- **iOS:** see Phase C of the roadmap. Needs an Apple Developer account, Sign in with Apple, account deletion and a privacy policy before App Store review.

## Contributing

Work happens in draft pull requests; nothing is merged without explicit approval. See [AGENTS.md](AGENTS.md) for the full workflow and the operating notes.
