# AWS CCP Masterclass Study App - Project Roadmap

**CloudMaster status (snapshot 2026-12-02; this file is the single source of truth for "which step are we on").** The app runs fully on the owner's laptop and has an arcade-quality core (Daily Run, sound and haptics, first-win onboarding, honest forecast, code-split fast load). The "Product Foundations" tranche (Phase H below) removed the App Store rejection risks that can be fixed without an Apple account: gambling mechanics re-skinned, in-app account deletion, privacy policy, terms and AWS disclaimer, anonymous analytics, a Pro subscription scaffold (off by default), and a content quality gate. **What blocks a submission now is owner action:** Apple Developer enrolment, a GCP project for the backend, review of the legal text and the content fact-check list, and key rotation. Phase H (P1 to P8) is complete. Item ids (A1, B4, G2, P1) are defined in the phase tables below; the older sections further down are kept as history.

---

## 🚀 The 6 Prioritized Tasks (from Interrupted PR)

These tasks are structured to deliver a robust, persistent, and highly polished full-stack preparation experience for the AWS Certified Cloud Practitioner exam.

| Priority | Task Name | Description | Status |
| :---: | :--- | :--- | :--- |
| **1** | **Cloudflare & Web-Ready Sign-In Setup** | Review, test, and adapt Firebase Authentication configurations (Authorized Domains, redirect handling, and cookie policies) to support seamless authentication when running on external web hosts like Cloudflare Pages/Workers, without breaking the dev environment. | ✅ Completed |
| **-** | **Global Streaks Leaderboard** | Implement a global study streak leaderboard in the dashboard, enabling users to fetch and display the top 5 learners' streaks securely from Firestore. | ✅ Completed |
| **-** | **Serverless AI Proxy & BUSCACHE Layer** | Move Gemini API interactions strictly to the server-side proxy `/api/gemini/professor-chat` and `/api/gemini/evaluate-interview`. Implement an in-memory BUSCACHE layer in `server.ts` to dramatically reduce redundant LLM calls and allow public usage without exposing API keys. | ✅ Completed |
| **2** | **Multi-Module Progress Persistence** | Extend the PostgreSQL (`user_progress`) schema and backend Express endpoints to fully persist student progress in sub-modules like *HonePathwayView*, *TrickQuestionSimulator*, and *TheDistractorVault*, ensuring no progress is lost across page sessions. | ✅ Completed |
| **3** | **Offline-to-Cloud State Reconciliation** | Design an intelligent syncing mechanism that handles state reconciliation for users starting as guests (stored in `localStorage`) or offline, merging their study sessions and logs cleanly upon authentication/reconnection. | ✅ Completed |
| **4** | **Technical Interview / Exam Simulator Archival** | Build database storage schemas to save and display historic technical interview transcripts, scores, and mock interview cards inside the student dashboard for comprehensive performance analysis over time. | ✅ Completed |
| **5** | **Graceful Session & Middleware Error Handling** | Refine backend auth middleware to handle network dropouts, stale Firebase tokens, or database connection pool timeouts gracefully without crashing or freezing active study timers. | ✅ Completed |
| **6** | **High-Fidelity Streak Landmark Visualizer** | Implement premium animated canvas celebrations (using particle or firework micro-interactions) in the dashboard when the study streak reaches significant milestones like the 3-day or 7-day targets. | 🟡 Partial (goal-completion confetti exists in `GoalConfettiBurst`; 3-day and 7-day streak landmark canvas not built) |

---

## 🛠️ The 14 Known TypeScript Errors (Recorded & Resolved)

To ensure strict type-safety and long-term codebase maintainability, here are the 14 compilation issues that were tracked, recorded, and successfully resolved:

1. **Duplicate Identifier 'streak'**
   - **File:** `src/components/DashboardView.tsx`
   - **Cause:** Duplicate prop registration in the Component interface and an internal duplicate state declaration.
   - **Status:** ✅ Resolved

2. **Property 'dbUser' Does Not Exist on Type 'Request'**
   - **File:** `server.ts`
   - **Cause:** Express's standard `Request` interface does not implicitly contain custom injected user structures.
   - **Status:** ✅ Resolved (Augmented request typing or cast as `any` in routing files)

3. **Implicit 'any' in Middleware Router Arguments**
   - **File:** `server.ts` & `src/middleware/auth.ts`
   - **Cause:** Middleware parameters `req`, `res`, and `next` lacked explicit Type definitions with `noImplicitAny` enabled.
   - **Status:** ✅ Resolved

4. **Relative Path Import Formatting in Client-side DB Handlers**
   - **File:** `src/lib/db-client.ts`
   - **Cause:** Mixing ES Module paths and importing from server schema without clean builds.
   - **Status:** ✅ Resolved

5. **Missing Named Import for `Flame` Icon**
   - **File:** `src/App.tsx`
   - **Cause:** The `Flame` icon component was introduced in header badge rendering but was omitted from the `lucide-react` imports block.
   - **Status:** ✅ Resolved

6. **Property 'uid' of Undefined Checking on Auth Objects**
   - **File:** `src/components/InteractiveProfessor.tsx`
   - **Cause:** Accessing `user.uid` without safeguarding that the `user` state was not null.
   - **Status:** ✅ Resolved

7. **Incorrect Type-Only Import for Enums**
   - **File:** `src/types.ts`
   - **Cause:** Attempting to use `import type` to load compile-time standard TypeScript enums.
   - **Status:** ✅ Resolved

8. **Loose 'any' Index Signatures for Flashcard Histories**
   - **File:** `src/components/StorageHub.tsx`
   - **Cause:** Object indices were not properly typed to key-value mappings of card IDs to review states.
   - **Status:** ✅ Resolved

9. **Invalid ISO String Conversion to Date Type**
   - **File:** `src/db/schema.ts`
   - **Cause:** Assigning database string timestamps directly to Drizzle table entries expecting native `Date` formats.
   - **Status:** ✅ Resolved

10. **Type safety around `process.env.GEMINI_API_KEY`**
    - **File:** `src/components/InteractiveProfessor.tsx`
    - **Cause:** Referencing NodeJS environment parameters directly in Vite client components instead of using the runtime configuration mapping.
    - **Status:** ✅ Resolved

11. **Drizzle ORM Foreign Key Schema Imports**
    - **File:** `src/db/schema.ts`
    - **Cause:** Incorrect named references to `users.id` in secondary table models.
    - **Status:** ✅ Resolved

12. **React 19 Types for `children` Props**
    - **File:** `src/App.tsx`
    - **Cause:** Standard components using implicit children properties which require explicit declaration in React 19 typing.
    - **Status:** ✅ Resolved

13. **JSON Manifest Resolution at Build-Time**
    - **File:** `src/lib/firebase.ts`
    - **Cause:** Importing local JSON configurations directly in TS source code without active `resolveJsonModule` in `tsconfig`.
    - **Status:** ✅ Resolved

14. **Type safety of local storage string deserialization**
    - **File:** `src/components/InteractiveProfessor.tsx`
    - **Cause:** Parsing potentially null variables returned from `localStorage` without a fallback or type coercion.
    - **Status:** ✅ Resolved

---

## 💻 Local Migration & App Store Launch (added 2026-12-01)

Migrating off Google AI Studio to a local Windows laptop, then shipping to the Apple App Store via Capacitor.

### Phase A: Run locally

| Step | Item | Status |
| :---: | :--- | :--- |
| A1 | `.env` created (`GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `SQL_*`); `.env.example` restored to the three app keys plus `SQL_*` placeholders | ✅ Done |
| A2 | Local PostgreSQL 18 database `awsccp` created; 10 Drizzle tables pushed with `npm run db:push` | ✅ Done |
| A3 | Fixed `.env` load order: `src/db/index.ts` now imports `dotenv/config` so the pool sees `SQL_*` (the health check reported `database: connected`) | ✅ Done |
| A4 | `PORT` env var supported in `server.ts` (default 3000) | ✅ Done |
| A5 | ElevenLabs TTS verified locally (`/api/elevenlabs/tts` returns `audio/mpeg`) | ✅ Done |
| A11 | Replaced non-existent primary model `gemini-4-hydrogen` (15 s timeout per call) with configurable `GEMINI_MODEL` (default `gemini-3.5-flash-lite`) and `GEMINI_FALLBACK_MODEL` (`gemini-3.1-flash-lite`); chat latency about 15 s down to about 1 s | ✅ Done |
| A12 | `npm run smoke` end-to-end API smoke test (19 checks: health/db, auth rejection, Gemini, ElevenLabs); 19/19 pass locally | ✅ Done |
| A13 | Upstash audit: **Vector** token works (index emptied 2026-12-02, backup kept locally); **Redis** host is dead (not used by the app); **Box** key (new) verified: test box created, ran `node -v`, and was deleted (0 boxes left). `@upstash/box` 0.8.1 and `@upstash/cli` 1.8.0 install fine (kept out of the repo for now) | ✅ Done |
| A14 | Honest readiness: headline readiness and CMI-16 stay 0 until real evidence exists; removed code that fabricated random study minutes for new signed-in users; Hub reads the localStorage keys the Vault and Architecture components actually write | ✅ Done |
| A15 | Build fix: `bun.lock` regenerated after adding Capacitor/PGlite (Cloudflare Pages runs a frozen bun install); `package-lock.json` removed; Dockerfile uses bun. PR #1 and #2 Cloudflare checks pass | ✅ Done |
| A16 | Upstash agent tooling: remote MCP server `https://mcp.upstash.com/mcp` added to the local Claude Code config (needs the user's browser OAuth sign-in via `/mcp`); 14 Upstash skills installed at project scope in `.claude/skills/` (untracked, not committed; review before committing) | 🟡 Installed, MCP sign-in pending |
| A17 | Upstash QStash (hosted, `qstash-us-east-1`) verified 2026-12-02: token valid, signing keys match the account, no schedules, queues or DLQ messages yet. Nothing in the app calls it (the `/api/sqs/*` queue is a Postgres simulation). QStash needs a public HTTPS callback URL, so local work uses the QStash dev server and production uses Cloud Run | ✅ Done |
| A18 | New Upstash Redis database (`holy-cicada-233339`) verified 2026-12-02: PING, SET/GET/DEL work with the REST token; empty. Planned use: shared rate-limit counters and caches for multi-instance Cloud Run (replaces the in-memory limiter maps and the disk `.cache`) | ✅ Done |
| A19 | Upstash Blob bucket `cloudmaster-assets` (private, free plan, CORS `http://localhost:3000`) created by the user; `UPSTASH_BLOB_TOKEN` in `.env`; `@upstash/blob` installed and `src/lib/blob.ts` added (server-side only, `getBucket()` returns null when unset). Verified 2026-12-02: put, exists, list, get, signed read URL and delete all work (private bucket: no public URL). The Upstash CLI is logged in locally (`upstash blob list` works). Not yet used by app code | ✅ Done |
| A20 | **Upstash Box is integrated:** Template Doctor (Learn tab). `POST /api/labs/template-doctor` (sign-in required, daily quota `QUOTA_LABS_USER_DAILY`, default 15) restores a pre-built snapshot with `cfn-lint` into a fresh Box with a deny-all network policy, writes the learner's template as a file (never into a shell command), runs `cfn-lint --format json`, and deletes the Box. A label-based reaper removes boxes that outlive a crashed request. Measured: about 2 to 8 s per check (vs 30+ s without the snapshot); verified a broken template returns 4 real findings, a clean one 0, empty and oversized input are rejected before any Box starts, and 0 lab boxes are left afterwards. Snapshot is rebuilt with `npm run box:snapshot` (id in `BOX_CFN_LINT_SNAPSHOT_ID`). Now part of **Sandbox Labs** (Learn tab: S3 Lab, IAM Linter, Template Doctor); signed-in browser flow verified with the Auth Emulator | ✅ Done |
| A21 | **Local sign-in without Google:** `localhost` is not in the Firebase project's Authorized Domains (AI Studio registered only its own hosts) and the Email/Password provider is disabled, so Google, email and guest sign-in all fail locally. `npm run dev:emulator` starts the Firebase Auth Emulator (firebase-tools 15.35.0 via npx, no Java needed) and the app with a one-tap "Local test account"; the server trusts emulator tokens only when `NODE_ENV` is not `production`. Verified: sign-in, `/api/progress` on Postgres, all labs. Production: `npm run firebase:login` then `npm run firebase:auth` enables Email/Password and Anonymous from `firebase.json`; `localhost` and the production domain must still be added under Authorized domains in the console. New email accounts get a verification email (Firestore writes need a verified email) | ✅ Done |
| A43 | **One honest calibrating state everywhere:** while the forecast is locked (fewer than 15 evidence points) the header pill used to show a partial evidence-scaled percentage (for example "6% Ready") next to a Hub that said it was still calibrating, which read as broken even for a signed-out guest. The pill now shows unlock progress ("5/15 to unlock"), Today's chip says "5 of 15 answers to unlock" and notes that repeats do not count, and the Progress dashboard labels its percentage "early read" until the forecast unlocks. Verified in the browser as a signed-out guest (partial progress, then a run that unlocks it: pill becomes a percentage, Today leaves CALIBRATING, no console errors). Note: `evidencePoints` also counts agent drill events, so a guest can unlock after fewer than 15 distinct card and question answers; not changed. The Daily Sprint ring still shows the raw percentage | ✅ Done |
| A42 | **Daily Run changes every day, and the forecast no longer gets stuck on "Calibrating":** (1) Root cause of the stuck forecast, reproduced by simulation: the forecast needs 15 *different* answered questions and cards, but the Daily Run served previously missed items first, so a learner who kept missing the same few saw the same ten items every run and stayed at 10 evidence points forever (`npm run daily:test`: old ordering still 10 after 8 runs). While calibrating, unseen items now come first (the forecast unlocks on run 2 in the same simulation; in the browser two all-wrong runs took a new learner from Calibrating to a forecast), the intro says so, and the finish screen shows "N of 15 different answers toward your pass forecast. Repeats do not count." (2) Daily themes: a deterministic rotation by local calendar day (Mixed Review, Security Day, Trap Hunt, Services Day, Flashcard Sprint, Billing Day, Cloud Concepts Day; no repeat on consecutive days, tomorrow's theme is shown on the banner). Domain days focus that domain and top up so a run is always ten items. Scoring 7+ on the day's run pays a fixed +25 XP bonus once per day, shown before the run. Not done: themes are not synced across devices beyond the date, there is no per-theme history or badge, and a signed-in account that is still on Calibrating for another reason (for example progress failing to load from the cloud) was not reproduced | ✅ Done |
| A41 | **Domain Boss Fights (G5 first part):** four bosses (one per CLF-C02 domain) on Today, 100 HP, 3 hearts. Only a correct answer to a real question hurts a boss (20 damage plus 5 per chained correct answer, capped at +15), a miss costs a heart and breaks the chain, nothing is random. Answers are recorded as real quiz evidence, so readiness moves only through genuine answers. Fixed rewards shown up front: +10 XP per hit, and the first victory over each boss pays +150 XP and one Reward Chest, once (repeat wins pay only the per-hit XP). Progress in `cm_boss_v1` (added to `progressReset.ts`), analytics `boss_fight_started/finished` (allowlisted, no ids). `npm run boss:test` (20 offline checks incl. every boss pool being large enough to win with misses). Verified in the browser at 1440 and iPhone 15: win, repeat win (no second bonus, exactly one chest from two wins), knock-out, Esc, no console errors. Not built: the weekly rotating raid, boss art, sound beyond the existing cues | 🟡 Started (weekly raid pending) |
| A40 | **AI route hardening (prompt-injection and abuse limits):** the tutor routes used to accept any client-built system prompt (a free general-purpose Gemini proxy), unbounded `contents` (up to the 6 MB body limit, each unique body also written to the disk cache) and interpolated unbounded `agentName`/`agentRole` into the system prompt; the only defence was a six-phrase keyword blocklist. New `src/services/aiGuard.ts`: text-only turns with roles `user`/`model`, at most 24 turns, 4,000 characters per turn (older turns are truncated, an oversized newest message is rejected), 20,000 total, system prompt at most 6,000, interview prompt at most 12,000, response schema at most 6,000; control and bidi characters stripped and fake `SYSTEM:` headers defused; agent labels cleaned to a short single line; and a fixed guardrail block (stay on AWS, treat messages and notes as data, never reveal the rules) is put in front of every Gemini system prompt, centrally in `generateTextWithFallback` and `streamTextWithFallback`, so no route can skip it. `npm run ai:guard-test` (25 offline checks). Verified live: malformed or oversized requests return 400 on all four routes, normal tutor chat and SSE streaming still work with knowledge-base grounding, hostile agent labels are neutralised, `npm run smoke` 22/22. A real off-topic plus extraction attempt was declined by the model (one sample). Honest limits: this reduces abuse, it cannot make a language model injection-proof; the model's refusal may mention a rule number; a signed-in learner can still ask the tutor AWS-adjacent questions that are not on the exam; input is not yet scanned for personal data | ✅ Done |
| A39 | **Honest cohort and one readiness number (first part of G7):** `GET /api/projections/global-benchmarks` used to **invent** a cohort when little data existed ("1,240+ learners", average 714, made-up pillar averages, labelled `source: cloudsql`) and the Hub fell back to a fake 70% "global average". Now it returns real numbers only: the latest projection per distinct learner, and `ready:false` with just the real `sampleSize` until `MIN_COHORT` (30) learners exist; pillar averages need 30 samples each. The Hub shows "Unlocks at 30 learners (N so far)", hides "Top N%", the cohort radar series and the per-pillar "Global avg / vs cohort" lines until then. Also, the Progress > Readiness dashboard (`DashboardView`) now uses the engine's readiness (`engineReadiness` prop) instead of its own flashcard + quiz formula, so the header pill, Today and the dashboard agree. Verified: real DB returns not-ready with 4 learners; 31 temporary test learners (plus a stale duplicate) produced correct aggregates (35 distinct, duplicate ignored, only qualifying pillars), then were deleted; UI shows the locked states with no console errors; seeded learner 55% in pill and dashboard, new learner 0% in both. Known: cohort rows are saved projections from learners who may still be calibrating (no per-row evidence flag), so early cohort averages will be noisy; leagues, promotion and shareable cards are still not built | ✅ Done (leagues pending) |
| A38 | **Store listing draft and screenshots (P8, C7, part of G12):** `docs/app-store/listing.md` (name, subtitle, promo text, keywords, description, what's new, age-rating answers, App Review notes, pre-submit checklist; every field length checked by script; conservative on trademarks: the name, subtitle and keywords avoid AWS/Amazon marks, the description names the exam with the non-affiliation line) and `npm run store:shots` (`scripts/store-shots.mjs`, Playwright is now a dev dependency, `bun.lock` updated and a clean frozen install plus build verified): 7 real screens in light and dark at exactly 1290 x 2796 (6.7-inch iPhone), output to git-ignored `store-assets/`. Reviewing the screenshots found a real design flaw, fixed: the Daily Run finish screen hugged the top with the lower half empty on phones, now vertically centred. Seeded demo progress shows a mid-prep learner (676 projected, 40% pass odds). Not done: 6.5/5.5-inch and iPad sets, the App Preview video, and the icon/splash check on a Mac. Known issues seen in the screenshots at the time (the header pill and the Readiness dashboard disagreeing, and a meaningless Global Cohort Rank tile) were fixed afterwards in A39; regenerate the screenshots with `npm run store:shots` before upload | ✅ Done (assets need Mac/Apple steps) |
| A37 | **Deploy readiness (P7, B4/B5 prep):** real SQL migrations (`drizzle/`, generated with `npm run db:generate`, applied by `npm run db:migrate` or the bundled `node dist/migrate.cjs`, admin credentials, optional `SQL_SSL`, grants the app user; local development keeps `db:push`). Verified: all 12 tables are built from an empty scratch database, a second run is a no-op, and the bundled migrate script runs under plain Node. The leaderboard moved from `.cache/leaderboard.json` to PostgreSQL (`leaderboard_entries`, `src/services/leaderboardStore.ts`, in-memory fallback, one-time import, removed on account deletion; verified upsert, ranking, removal). Dockerfile now copies `drizzle/` and has a healthcheck; `.github/workflows/ci.yml` runs lint, build, content audit (+ self-test) and a container build with health, legal-page and guard checks (YAML parses; **not yet run on GitHub**). `docs/deploy-cloud-run.md` is the Cloud Run and Cloud SQL runbook (**not executed**). **Found and fixed a production-blocking bug:** the production bundle crashed at startup because `@upstash/box` is ESM-only and was `require()`d; it is now loaded with a dynamic `import()` (verified the bundle starts and serves the app, legal pages and guarded APIs). Not verified: the Docker image build (Docker not installed locally), anything on GCP | ✅ Prepared, deploy pending |
| A36 | **Content quality gate (P6):** `npm run content:audit` (`scripts/content-audit.ts`) validates all 160 study items (65 trap questions, 51 flashcards, 18 vault pairs, 16 verified questions, 10 blueprint checks): valid correct answer, 4 distinct options with explanations, known domain ids, no duplicate ids or identical options, near-duplicate and giveaway warnings. `--self-test` injects broken items and fails unless every defect is reported (verified: passes). `--write` regenerates `docs/content-review.md`, a list of 31 items that state perishable facts (prices, limits, sizes, absolutes, counts) for an AWS-certified reviewer to fact-check before launch. Current content: 0 errors, 0 warnings. **The audit cannot prove AWS facts are current; the human review is still required** | ✅ Done (human fact-check pending) |
| A35 | **Pro subscription scaffold (P4):** server-side entitlements (`users.plan`, `pro_until`, `entitlement_source`; `src/services/entitlements.ts`, fail-closed to free). `PRO_GATING=on` makes signed-in free learners use smaller daily quotas (`QUOTA_GEMINI_FREE_DAILY` 100, `QUOTA_AUDIO_FREE_DAILY` 30, `QUOTA_LABS_FREE_DAILY` 3) while Pro keeps the `QUOTA_*_USER_DAILY` limits; with gating off (default) nothing changes. `GET /api/entitlements`; dev-only `POST /api/dev/entitlement` (Auth Emulator only, 404 in production); `POST /api/webhooks/revenuecat` (timing-safe `REVENUECAT_WEBHOOK_SECRET`, `app_user_id` = Firebase uid, EXPIRATION revokes, purchase/renewal grant until the period end, past or cancel events never grant early). Client: `VITE_PRO_ENABLED` flag (off), `ProPaywall` (store price slot, renewal disclosure, Restore Purchases, legal links, honest "not available yet" state), `ProCard` in Preferences and a banner in Sandbox Labs, swappable `PurchaseProvider` (`src/services/purchases.ts`, stub until a real provider is registered). Verified: free caller hit 429 with `proRequired` after the free limit, Pro raised it, forged and missing webhook auth got 401, expiry and purchase events flipped the plan; UI shows card, banner and paywall at desktop and iPhone 15 with no fake buy button. The paywall lists only the three limits the server enforces (mock exams and the offline pack are not gated, so they are not advertised). Not done: RevenueCat Capacitor plugin and App Store Connect products (need the Apple account), Apple-side receipt reconciliation beyond the webhook, deleting a user does not cancel their Apple subscription (must be stated to users) | ✅ Done (purchases pending Apple account) |
| A34 | **Anonymous analytics and retention metrics (P5):** `src/lib/analytics.ts` queues allowlisted events (`app_open`, `tab_viewed`, `first_win_answered`, `daily_run_started`/`completed`, `sign_in_completed`, `lab_run`; `paywall_viewed` reserved) and sends them to `POST /api/events` with a random per-device id (`cm_anon_id_v1`), never the account id, email or free text. The server validates the id, caps a batch at 20 and stores only allowlisted names and scalar props (`src/services/analyticsEvents.ts`, table `app_events`). Opt-out switch in Preferences (and Do Not Track) stops collection and resets the id; account deletion resets it too. `npm run metrics [days]` prints D1/D7 retention by cohort day and the event funnel. Privacy policy, privacy manifest and label answers updated. Verified: endpoint rejects bad ids, unknown events and non-allowlisted or unsafe props; a fresh-learner browser run stored the expected events with no identifiers; after opt-out 0 events are sent and no new id is created; metrics script runs. Known: dev mode double-fires `tab_viewed` (React StrictMode); events are not deduplicated server-side | ✅ Done |
| A33 | **Legal pages and disclosures (P2, C5):** `/privacy`, `/terms` and `/support` are served by Express (`src/services/legalPages.ts`; text drafted from the real data flows: Firebase, Firestore, Postgres, Gemini, ElevenLabs, Upstash, leaderboard, deletion path) with the AWS non-affiliation disclaimer on every page. `SUPPORT_EMAIL` and `LEGAL_ENTITY_NAME` fill the contact and entity (a visible placeholder and a production warning show until `SUPPORT_EMAIL` is set). In-app links and the disclaimer are in Preferences and on the sign-in prompt (`LegalLinks.tsx`, native-shell aware via `VITE_API_BASE_URL`). Added `ios/App/App/PrivacyInfo.xcprivacy` and `docs/app-store/privacy-labels.md`. Verified: all three pages return 200 with the configured email, entity and disclaimer, render without overflow in light and dark on desktop and iPhone 15, in-app links open them. **Owner must:** review the text (draft, not legal advice), set `SUPPORT_EMAIL` and `LEGAL_ENTITY_NAME`, add the manifest to the Xcode target. Not verified: Xcode privacy report | ✅ Done (text needs owner review) |
| A32 | **In-app account deletion (P1, C4, guideline 5.1.1(v)):** Progress > Goals & Studio Settings > Delete account (typed `DELETE` confirmation). `deleteAccountEverywhere()` (`src/lib/firebase.ts`) removes the learner's Firestore documents as the owner (profile, sessions, podcasts, progress, leaderboard doc), then `DELETE /api/account` deletes every Postgres row for the user in one transaction, drops the leaderboard copy and deletes the Firebase Auth user, then the client signs out, clears local progress and reloads. Verified with the Auth Emulator: before 4 tables held rows, after the user row and all dependents are gone, the emulator account is gone, the browser is back to empty guest defaults, wrong confirmation text keeps the button disabled. Not verified: the Firestore deletions against real Firestore (the emulator run only covers Auth, so those deletes time out harmlessly); a stale ID token can still call the API until it expires (the client signs out immediately) | ✅ Done |
| A31 | **D12 resolved: gambling mechanics re-skinned (P3):** slot machine games are behind `VITE_ENABLE_SLOT_GAMES` (default off, `src/lib/flags.ts`) and are removed from the build, navigation, command palette and Dashboard tiles. "Loot crates" are now **Reward Chests**: one fixed reward per rarity (`previewCrateReward`), shown before opening; the random 25% Socratic drop became "every 5th correct checkpoint earns a chest" (this also fixed lost checkpoint counters); slot play no longer feeds the readiness bonus. All visible "loot/mystery/jackpot" wording was replaced. Verified: built bundle has no slot code or casino strings; Arcade shows Lightning Blitz and Scenario Matcher only; chest contents visible before opening. Side effect: rare chests are now always +250 XP (no badges from chests) | ✅ Done |
| A30 | **First 60 seconds (G6):** a brand-new learner sees one real exam question first (`FirstWinCard`, the shortest scenario, no sign-up, instant feedback, +10 XP and confetti on a correct answer, a kind message on a miss that still counts as evidence). The sign-in prompt and placement invite appear only after it is finished; it never returns (`cm_first_win_v1`, cleared by Reset All Progress). Also: the headline readiness is now scaled by evidence (answers / 15) so one answer reads about 3%, not 21%; agent pop-up bubbles are silenced during the first question and Daily Runs (`src/lib/focusMode.ts`). Verified in Playwright, desktop and iPhone 15, correct and wrong paths, no errors | ✅ Done |
| A29 | **Vendor chunks and non-blocking fonts (G10):** `vite.config.ts` `manualChunks` splits Firebase (680 KB), React, motion and icons into stable vendor chunks (parallel download, cache survives app-only deploys). Google Fonts moved from a CSS `@import` (two serial requests before render) to preconnected `<link>` tags in `index.html`. Breakdown of the first load: Firebase 168 KB gzip, app 149, React 67, motion 41, icons 12. Pera wallet chunk (320 KB) loads only on the Algorand page | ✅ Done |
| A28 | **Faster first load and honest loading state (G10 start):** the tabs (Learn, Practice, Tutor, Progress), the confidence modal, command palette, audio tour, Algorand portal and Agent Swarm Hub are now lazy-loaded (`React.lazy`), with idle preloading so tab switches stay fast (Learn 624 ms, Practice 413, Tutor 115, Progress 349 in Playwright). Main bundle 3,821 KB to 1,591 KB (1,009 to 434 KB gzip). Also: while saved progress loads, the header pill, Today forecast and Confidence Hub show placeholders instead of flashing "0%" and "Calibrating" (`progressLoading` in `App.tsx`) | ✅ Done |
| A27 | **Sound and haptic grammar (G3 v1):** `src/utils/sfx.ts` plays one synthesized cue per event (correct, wrong, rising combo on a pentatonic ladder, level-up, star, finish, tap) with a persisted mute and volume (`cm_sfx_v1`); `SoundToggle` is in the header and inside the Daily Run; `triggerHaptic` now uses Capacitor Haptics on iOS (Taptic Engine) and the Vibration API elsewhere. Verified in Playwright: 6 oscillators on 2 answers, 0 when muted, mute persists across reload, no errors. Not tested on a real iPhone | ✅ Done |
| A26 | **Daily Run and wallet-linked bounties (G1 start, G2, bounty move):** `DailyRun` (10 mixed trap and flashcard questions, combo x1.5/x2/x3, XP bar, stars, finish screen, keyboard play) is the big banner on Today; answers feed readiness evidence and minted trap cards. Design tokens, spring presets (`src/lib/motion.ts`) and skeleton loaders added. Swarm Agent Bounties moved from the Agent Swarm Hub into Web3 Credentials > Swarm Agent Bounties: a wallet must be linked to accept one, each solve records a claim receipt under the wallet address (off-chain, nothing is sent on-chain), and a bounty can no longer be replayed for XP. Verified in Playwright (desktop light and dark, iPhone 15): full run, saved quiz evidence, bounty locked then solved once | ✅ Done |
| A25 | **Dark mode from the desktop header:** a sun/moon button next to Quick Search and a `Ctrl/Cmd+Shift+D` shortcut toggle dark mode (it was only in Progress > Preferences); the choice persists and defaults to the system setting. Also: the Confidence Hub Pass Gauge tab is locked until the forecast is ready (no scaled score, pass odds, cohort rank or what-if simulator from a handful of answers) and the header pill shows the plain percentage. Verified at 1440 px in light and dark on Today, Learn, Sandbox Labs and the Hub; the toggle persists across reload; no page errors. Known: the cohort rank ("Top 1%" of 6 learners) is not meaningful, tracked in G7 | ✅ Done |
| A24 | **Honest forecast and guest onboarding:** a guest with a few answers saw "projected score 307" (23% readiness = 100 + 0.23 x 900), and "Reset All Progress" left it there because it only cleared study/quiz history while readiness also reads the Distractor Vault, Architecture Studio, game stats, review schedules and AI workforce memory (and their Firestore copies). Now: `Reset All Progress` asks for confirmation, clears every progress store locally and in Firestore (`src/services/progressReset.ts`, `clearUserFirestoreProgress`) and reloads; with no evidence the per-area scores and pass odds are 0 instead of baseline floors; the scaled score and pass odds stay hidden ("Calibrating", with a progress ring) until `FORECAST_MIN_EVIDENCE` (15) answers exist (`evidencePoints`/`forecastReady` in the report; header pill, Today hero, Confidence Hub, flashcards and tutor strips). New `GuestSavePrompt` on Today explains why to sign in (dismissible, compact on phones). Verified in a browser: reset takes 28% to 0% with all stores cleared; empty and sparse guests show Calibrating, a 22-answer guest shows a real forecast; no overflow at 1440 and iPhone 15. Known gap: the Progress > Readiness widget (`DashboardView`) still has its own simpler flashcard+quiz percentage, so two readiness numbers exist in the app | ✅ Done |
| A23 | **Progress no longer resets across sessions (Exam Confidence Hub readiness and scaled points):** readiness and scaled score are computed from saved study and quiz history, and three things could wipe that history. (1) A failed cloud load looked like "no saved progress" and the app then saved the empty result over the real data; the client now distinguishes the two (`loadProgressFromCloud`) and writes to the cloud only after a successful load, retrying every 15 s. (2) Nothing was kept in the browser while signed in; a per-account copy (`aws_user_<uid>_progress_v1`) is now the fallback. (3) The server accepted any save; `POST /api/progress` now keeps total and per-day minutes monotonic and ignores an empty study/quiz history unless the client sends `allowReset` (Reset buttons only). Verified: server guard (stale empty save ignored, growth kept, explicit reset works) and a browser run where a new session shows the same readiness (31%) with the cloud up and with `/api/progress` returning 500, with the server copy untouched | ✅ Done |
| A22 | **Firestore rules audit (firebase-security-rules-auditor):** owner-only, validated, default-deny; score 4/5. Fixed: root `users/{uid}` doc no longer accepts unvalidated writes; public leaderboard needs a verified, non-anonymous account (rules and `/api/leaderboard`) and an https photo URL. Remaining minor: list items beyond the first are not type-checked, nested maps (messages, scorecards, recentEvents) only size-capped, no per-user document count cap. Rules not yet deployed or emulator-tested (the Firestore emulator needs Java) | 🟡 Fixed, not deployed |
| A6 | Add a real `GEMINI_API_KEY` to `.env` (health shows `aiConfigured: false`; the professor chat returns mock answers until set) | ✅ Done (key set and verified) |
| A7 | Rotate the keys that were exposed in the old uncommitted `.env.example` (xAI, DeepSeek, Inception, ElevenLabs) | ⏳ Pending (needs user; also rename `GITHUB_PRIVATE_KEY`, which is a personal access token, to `GITHUB_TOKEN`) |
| A8 | Verify Firebase Auth and Firestore on `localhost` (add `localhost` to Firebase Authorized Domains; confirm the `ai-studio-…` Firestore DB exists in the project) | ⏳ Pending |
| A9 | Create a dedicated Postgres app user for `awsccp` instead of using the `postgres` superuser | ⏳ Pending |
| A10 | Remove the unused PGlite `db:local` script and dev dependencies | ⏳ Pending |

### Phase B: Production readiness

| Step | Item | Status |
| :---: | :--- | :--- |
| B1 | Dockerfile and `.dockerignore` for Cloud Run | ✅ Added (not yet built; Docker not installed locally) |
| B2 | CORS allowance for native shells (`capacitor://localhost`, plus `CORS_ORIGINS`) | ✅ Done |
| B3 | **Security (in progress).** Done 2026-12-02: rate limiter no longer trusts a client-supplied `X-Forwarded-For` (it keyed on it, so a fake IP per request bypassed the limit); `trust proxy` is set from `TRUST_PROXY_HOPS` (Dockerfile sets 1 for Cloud Run); limiter maps are swept so they cannot grow without bound; `POST /api/leaderboard` now requires a verified Firebase token, takes the uid from the token, sanitises fields and caps the list; `GET /api/leaderboard` never returns emails. **Correction:** the SQS `purge`/`redrive-dlq`/`send` routes were wrongly described as open; they only act on the signed-in user's own rows and do nothing for anonymous callers. **Also done 2026-12-02:** rate limits and daily per-user quotas (Gemini 40 guest / 300 signed-in, audio 20 / 100, tunable via `QUOTA_*` env) now count in Upstash Redis (shared across Cloud Run instances, 24 h expiry) with an in-memory fallback when Redis is unreachable; signed-in callers are keyed by verified uid, guests by IP; 429 responses explain the quota. Verified: quota enforced after N calls, counters visible in Redis with TTL, fail-open when Redis is down. Prompt-injection and abuse limits for the Gemini routes are done (A40). Still to do: return 401 instead of a fake success for bad tokens on the SQS routes | 🟡 Partly done |
| B4 | Move `.cache` persistence off local disk (Cloud Run disk is ephemeral). **TTS clips and podcast episodes done:** `src/services/audioStore.ts` reads disk then the private Blob bucket (`audio-cache/`), writes both (verified miss, disk hit, Blob hit with disk backfill). Still on disk: leaderboard, weak-spot briefings, AI text caches | 🟡 Leaderboard moved to Postgres (A37); AI text caches stay on disk by design (regenerable) |
| B5 | Production Postgres on Cloud SQL (SSL, dedicated user, migration step; there is no `drizzle/` migrations folder yet) | 🟡 Migrations generated and verified (A37); instance not created |
| B6 | Deploy backend to Google Cloud Run; deploy `firestore.rules`; add production domain to Firebase Authorized Domains | ⏳ Pending (needs GCP project) |
| B7 | Smoke tests (`/api/health`, auth middleware) and bundle code-splitting (`manualChunks`) | ⏳ Pending |

### Phase C: iOS App Store (Capacitor)

| Step | Item | Status |
| :---: | :--- | :--- |
| C1 | Capacitor installed, `capacitor.config.ts` and `ios/` project generated; `src/lib/apiBase.ts` routes `/api` to `VITE_API_BASE_URL` in the native shell. Scripts: `cap:sync`, `cap:assets` | ✅ Done (not yet built in Xcode) |
| C2 | Enroll in the Apple Developer Program and confirm the bundle ID (placeholder `com.kudbee.cloudmaster`) | ⏳ Pending (needs user) |
| C3 | Sign in with Apple (required because Google sign-in is offered, guideline 4.8) | ⏳ Pending |
| C4 | In-app account deletion (guideline 5.1.1(v)) | ✅ Done (A32) |
| C5 | Privacy policy and terms pages, App Store privacy labels, `PrivacyInfo.xcprivacy` | ✅ Drafted (A33), owner review pending |
| C6 | Native features to avoid a 4.2 "web wrapper" rejection: haptics, offline mode, study-reminder notifications, native audio | ⏳ Pending |
| C7 | App icon (1024px source), splash screen, App Store screenshots | ⏳ Pending |
| C8 | Cloud Mac build and signing (Codemagic or GitHub Actions macOS), TestFlight beta, then App Store submission | ⏳ Pending |

---

## 🚀 Phase D: App Improvement Ideas (added 2026-12-01)

Provider keys verified locally on 2026-12-01 (values stay in `.env` only):
- **Inception `mercury-2`:** both keys return model lists and chat completions in about 1 second. Mercury is a reasoning model, so use `max_tokens` of 500 or more (an 80-token cap was consumed entirely by reasoning and returned no text). Inception reportedly blocks cloud/AWS IPs, so test it from Cloud Run before relying on it in production.
- **xAI:** key is valid. Models include `grok-4.20-non-reasoning`, `grok-4.20-reasoning`, `grok-4.3` through `grok-4.7` and the `grok-imagine-*` image/video models. A `grok-4.20-non-reasoning` chat completion works.
- Neither provider is wired into the app yet. Gemini is still the only AI backend, and `GEMINI_API_KEY` is still empty.

| Step | Idea | Why it matters | Status |
| :---: | :--- | :--- | :--- |
| D1 | **Provider-agnostic AI layer** in `server.ts`: one `generate()` with a fallback chain, Gemini → Inception `mercury-2` (fast, cheap drills and question generation) → xAI Grok (deep explanations) | Removes the single point of failure and the empty-Gemini-key problem, and cuts cost and latency on high-volume routes | 💡 Proposed (Gemini model now configurable via `GEMINI_MODEL`; Inception and xAI keys verified but not wired) |
| D2 | **Real exam simulator**: 65 questions (50 scored + 15 unscored), 90-minute timer, scaled score 100–1000 with a 700 pass mark, weighted by the four CLF-C02 domains (Security 30%, Technology 34%, Cloud Concepts 24%, Billing 12%) | The core outcome users pay for; today's mixed quizzes and games don't mirror the real exam | 💡 Proposed |
| D3 | **Spaced repetition (FSRS or SM-2)** for flashcards, the Distractor Vault and missed questions, with a daily review queue | Biggest proven retention gain; uses data the app already stores | 💡 Proposed |
| D4 | **Adaptive weak-area targeting**: pick the next questions by domain and service accuracy, and show a domain-level readiness score | Turns the telemetry in `ProactiveGapFiller` and `ReadinessMilestones` into guidance | 💡 Proposed |
| D5 | **Question quality pipeline**: AI-generated questions get a second-model verification pass, a "report this question" button, and the `verified_questions` table as the source of truth | Wrong answers in an exam-prep app destroy trust and invite bad reviews | 💡 Proposed |
| D6 | **Offline-first study mode**: cache question banks and lessons locally (IndexedDB), queue progress writes and sync later (builds on Task 3 reconciliation) | Study on planes and trains; important for native-app quality | 💡 Proposed |
| D7 | **Study reminders and streak protection**: local notifications at the user's preferred time, an iOS home-screen widget for streak and next review | Retention and daily-active use | 💡 Proposed |
| D8 | **Voice-first learning**: use the existing ElevenLabs narrators for hands-free review sessions, with speech-in answers | Differentiator; reuses Task 11 and Task 24 audio infrastructure | 💡 Proposed |
| D9 | **Code health**: `server.ts` is about 3,900 lines in one file, so split it into route modules (ai, audio, progress, leaderboard, agents) with shared middleware | Faster builds, testability, safer changes | 💡 Proposed |
| D10 | **Test and quality gates**: Vitest for services (gamification, audio cache, reconciliation), Playwright smoke flows, CI running lint, build and tests | No tests exist today; needed before store submissions | 💡 Proposed |
| D11 | **Accessibility and polish**: VoiceOver labels, Dynamic Type, reduced-motion respect for confetti and slot animations, high-contrast checks | App Store quality bar and review risk | 💡 Proposed |
| D12 | **Apple rating risk: simulated gambling.** `NewAgeSlotMachine`, loot crates and boss raids may force a 17+ age rating or draw review scrutiny (guidelines 5.3 and 1.4), which hurts a study-app audience. Decide whether to keep them, soften them (no slot-reel or "gamble" language), or ship them only in the web build | Avoids a rejection or a bad age rating late in submission | ⚠️ Needs decision |
| D13 | **Analytics and crash reporting** (privacy-respecting) to see where learners drop off | Data to prioritise everything above | ✅ Analytics done (A34); crash reporting not yet (needs Crashlytics and a privacy-policy update) |
| D14 | **Monetisation plan**: free tier plus Pro (full exam simulator, unlimited AI tutor) using StoreKit or RevenueCat; note Apple requires in-app purchase for digital content | Needed to cover Gemini, ElevenLabs and hosting costs at scale | 🟡 Scaffold built and off by default (A35); real purchases need the Apple account |

---

## 🧭 Next Steps, in Order (updated 2026-12-02)

PRs [#1](https://github.com/KudbeeZero/aws-google-final/pull/1) (local migration, iOS shell, labs, Redis limits, Blob, Vector, Box) and [#2](https://github.com/KudbeeZero/aws-google-final/pull/2) (Swarm Hub redesign) were merged into `main` on 2026-12-02 with the user's approval. Work in progress lives on branch `chore/firebase-auth-and-rules` (Firebase auth/rules config, Firestore rules audit fixes, guest-to-email linking, progress persistence A23); it is pushed but has no PR yet. Agents never merge without explicit approval.

| Order | Step | Roadmap items | Needs user? | Status |
| :---: | :--- | :--- | :---: | :--- |
| 1 | **Security hardening (continue):** rate-limit bypass, leaderboard writes, Redis-backed limits and per-user quotas, account deletion done; prompt-injection hardening done (A40); next **rotating the exposed keys** | B3, A7 | Key rotation only | 🟡 In progress |
| 2 | **Vector memory:** E1 to E3 done (dense index, 164-doc knowledge base, grounded tutor with [KB] citations). Next: E5 dedupe, E4 per-learner memory with E7 privacy | Phase E | None | 🟡 In progress |
| 3 | **Prove it locally:** done: `localhost` authorized, Email/Password and Anonymous enabled, Google sign-in verified on localhost, Auth Emulator for tests, progress persistence (A23). Remaining: deploy the hardened `firestore.rules` (`npm run firebase:rules`, needs the user's go-ahead), signed-in browser test of Hub cloud sync, dedicated Postgres user, Inception and Grok fallback chain | A8, A9, D1 | Rules deploy approval | 🟡 Mostly done |
| 4 | **Deploy backend:** prepared (P7/A37): migrations, Postgres leaderboard, CI, runbook [docs/deploy-cloud-run.md](docs/deploy-cloud-run.md). Needs a GCP project with Cloud Run and Cloud SQL and the owner's approval to run it, then `firestore.rules` and Authorized Domains | B4, B5, B6, P7 | GCP project, deploy approval | 🟡 Prepared, not deployed |
| 5 | **Apple blockers:** done without an account: account deletion (A32), privacy policy, terms, disclaimer, privacy manifest (A33), D12 (A31). Still needs the account: Developer Program enrolment and bundle ID, Sign in with Apple, RevenueCat products and plugin, native push, icon/splash/screenshots on a Mac | C2, C3, C6, C7, P4 | Enrolment | 🟡 Partly done |
| 6 | **Ship:** cloud Mac build and signing, TestFlight, App Store submission | C8 | Apple account | ⏳ Pending |
| ∥ | **Pro arcade polish (parallel track):** done: G1 start, G2 Daily Run, G3 v1, G6 first win, G10 start. Next desktop-buildable: G5 boss fights, G7 leagues, G4 architecture builder, G11 quality gates. Needs Apple account: G8, G9, G12. See Phase G | G1 to G12 | Apple account for G8, G9, G12 | 🟡 In progress |

**Verified so far:** lint and build pass; `npm run smoke` 19/19 (15 without AI calls); local Postgres `awsccp` connected; Gemini (`gemini-3.5-flash-lite`), ElevenLabs, Inception `mercury-2`, xAI, Upstash Vector and Upstash Box keys all work; GitHub token authenticates. Mobile and desktop UI checked with headless Chromium screenshots. **Not yet verified:** Firebase sign-in and Hub cloud sync, the iOS app in Xcode, the Docker image, dark mode, a real device, and the cross-aware tutor strip with real workforce data.

**Working but unused credentials:** Inception, xAI, Upstash Vector (empty), Upstash Box, Upstash QStash, Upstash Redis (new database, empty), Upstash Blob (`cloudmaster-assets`, empty). `GITHUB_PRIVATE_KEY` is a PAT, unused by the app.


---

## 🧠 Phase E: Upstash Vector Memory (planned 2026-12-02)

**State today:** the Upstash Vector index in `.env` was emptied on 2026-12-02 (its 144 vectors belonged to an unrelated agent-memory project and were backed up locally, not in the repo). The index is a **SPARSE** index with **no built-in embedding model**, so it cannot accept plain text or do semantic similarity. Index type and embedding model cannot be changed after creation. Upstash Redis in `.env` is dead (host no longer resolves) and the Box key is rejected; neither is used by the app.

**Decision needed first:** create a new **dense** index with a built-in embedding model (for example an English MiniLM/BGE-class model, cosine similarity) in the Upstash console and put its URL and token in `.env`. Using Upstash's built-in embeddings means no extra embedding API key or cost on our side. Keep the sparse index only if we also want keyword (BM25) hybrid search.

| Step | Item | Detail | Status |
| :---: | :--- | :--- | :--- |
| E1 | **Server-side vector service** | `src/services/vectorMemory.ts` using `@upstash/vector`; all calls proxied through Express `/api/*` (keys stay server-side per AGENTS.md); graceful no-op fallback when the index is not configured, so local dev and guest mode keep working. Built with REST via fetch (no SDK), 1.5 s query timeout | ✅ Done |
| E2 | **Knowledge base namespace `kb`** | Embed the question bank (`verified_questions`, seed questions), Blueprint chapters, Distractor Vault pairs and cheat-sheet notes with metadata (`certTrack`, `domainId`, `pillar`, `type`). Seeded with `npm run kb:seed`: 164 docs (domains, flashcards, trick questions, distractor pairs, Blueprint chapters, seed verified questions). Upsert on verification still to add | 🟡 Seeded |
| E3 | **Tutor RAG** | `/api/gemini/professor-chat` and `/professor-stream` retrieve top-k `kb` items for the learner's message and weakest domain and add them to the system prompt as grounded context; cite the source in the answer. Cuts hallucination and Gemini tokens. Done for both routes (the stream also sends a `sources` event); verified the tutor cites [KB1]/[KB2]. `GET /api/knowledge/search` added (AI burst limit) | ✅ Done |
| E4 | **Per-learner memory namespace `user-<uid>`** | Store short memory notes (misconceptions, weak concepts, tutor takeaways) as vectors; recall the most relevant ones per question. Complements the structured Postgres/Firestore workforce memory (D1 cross-aware tutor) with semantic recall | ⏳ Planned |
| E5 | **Question quality & dedupe** | Before saving an AI-generated question (roadmap D5), query `kb` for near-duplicates and reject above a similarity threshold; also find "similar traps" for the Distractor Vault | ⏳ Planned |
| E6 | **Semantic search** | Upgrade the Cmd+K search to semantic results over lessons, questions and flashcards | ⏳ Planned |
| E7 | **Privacy & lifecycle** | Per-user namespace is deleted on account deletion (App Store guideline 5.1.1(v), roadmap C4); no PII beyond a pseudonymous uid; opt-out toggle; never store raw chat transcripts, only distilled notes | ⏳ Planned |
| E8 | **Tests & cost guardrails** | Smoke test for retrieve/upsert (skipped when unconfigured); cap top-k and snippet size; rate limit memory writes per user | ⏳ Planned |

**Suggested order:** new dense index, then E1, E2, E3 (biggest quality win), then E5 and E4, then E6. E7 ships with E4.

---

## ⚙️ Phase F: Durable Jobs & Sandboxed Labs (planned 2026-12-02)

Builds on Upstash QStash / Workflow (verified) and Upstash Box (verified: a box starts in about 1.4 s with Python 3.13, Node 22, git, curl and internet; `cfn-lint` and moto plus the AWS CLI both ran inside it; no Docker or ffmpeg; pricing, concurrency and runtime limits not yet known). Do roadmap B3 (route auth, quotas) first because labs execute user input.

| Step | Item | Detail | Status |
| :---: | :--- | :--- | :---: |
| F1 | **Box reaper** | A local label-based reaper (every 5 min, deletes lab boxes older than 10 min) ships with A20. A QStash delayed-delete message per box would make this work across multiple Cloud Run instances | 🟡 Local reaper done |
| F2 | **Template Doctor** | Learner submits CloudFormation or an IAM policy; a box runs `cfn-lint` and the tutor explains the real findings. CloudFormation (cfn-lint) and IAM (parliament plus least-privilege checks for full admin, service wildcards and Allow+NotAction) both shipped, each with an Explain-with-Professor button | ✅ Done |
| F3 | **Hands-on S3/IAM lab** | Per-learner box with moto and the AWS CLI; the tutor sets a task and grades the resulting state. Authenticated, rate-limited `/api/labs/*`; pre-baked snapshot to skip the 24 s install. **S3 Lab shipped:** `POST /api/labs/s3`, three graded challenges (`src/data/s3Labs.ts`); commands run without a shell (shlex), only `aws s3`/`s3api`, endpoint flags blocked; verified all three pass with the answer and injection attempts stay inert. IAM role lab still to add | 🟡 S3 done |
| F4 | **Question factory** | Scheduled Workflow generates questions, verifies them with a second model, dedupes against Vector, and opens a draft PR for review | ⏳ Planned |
| F5 | **Durable audio and reminders** | Move podcast rendering off the request path with Workflow and store the audio in the Blob bucket, serving it through short-lived signed URLs; QStash cron for daily study-reminder pushes (iOS) | ⏳ Planned |
| F6 | **Real queue behind `/api/sqs/*`** | Optionally back the simulated SQS exam feature with QStash queues and its DLQ | 💡 Idea |

---

## 🏆 Phase G: Pro Arcade Polish, the "App of the Week" Track (planned 2026-12-02)

**Goal:** make CloudMaster feel like a premium, game-quality study app that Apple's editors would feature: instantly clear, delightful every few seconds, fast, accessible, and built on iOS platform features. Study content stays honest (no invented scores; see A24); the *feel* becomes the product.

**What Apple's editors look for** (from public App Store editorial guidance): a clear idea executed with craft; beautiful, consistent design; delight and surprise; smooth performance; accessibility and localization; thoughtful use of platform features (Sign in with Apple, haptics, widgets, Live Activities, Siri and App Intents, iPad); privacy-respecting; and a story the app can tell (here: "pass the AWS exam in 30 days, playing"). Editors pick from polished releases that were submitted for consideration, so Phase G ends with a submission package (G12).

**Where we are:** strong content and mechanics already exist (flashcards with spaced repetition, trap simulator, Lightning Rush, slot and boss modes, gamification XP, levels and loot, AI tutor with audio, sandbox labs). What is missing is *cohesion and juice*: one core loop with game feel, a design system, motion and sound, and platform depth. Desktop-first today; items marked 🖥 can be built and verified on the laptop now.

| ID | Item | What "pro" looks like | Needs | Status |
| :---: | :--- | :--- | :---: | :---: |
| G1 | 🖥 **Design system and motion** | One token set (color, type scale, radius, elevation, spacing) for light and dark; spring-based motion on press, enter and exit (GPU-only transforms); skeleton loaders instead of spinners; `prefers-reduced-motion` honored everywhere; consistent 44 px touch targets (Tasks 8, 21, 26 done) | None | 🟡 Started: tokens, motion presets, skeleton, press/reward animations exist; not yet adopted app-wide |
| G2 | 🖥 **Daily Run: one core loop** | A 5-minute run that mixes due flashcards, trap questions and one lab-style challenge; combo multiplier, streak flame, XP bar that fills with spring physics, level-up and perfect-run celebrations; a finish screen with the next best action. Reuses `gamificationService`, FSRS and Lightning Rush. Becomes the big button on Today | None | ✅ v1 done (A26). Missing: lab-style challenge in the mix, sound (G3) |
| G3 | 🖥 **Sound and haptic grammar** | Short, consistent cues for correct, wrong, combo, level-up and unlock (extend the Web Audio engine in `slotAudio.ts`); mute and volume in the header; Capacitor Haptics map on iOS (`triggerHaptic` styles already exist) | None | 🟡 v1 done (A27): cues, mute, native haptics. Not yet on flashcards, practice and tutor; volume slider UI missing |
| G4 | 🖥 **Interactive architecture builder** | Drag services onto a canvas, draw connections, and get graded against rules (Multi-AZ, least privilege, cost); extends Visual Architecture and the Box labs (a real `cfn-lint` check on the exported template) | None | ⏳ Planned |
| G5 | 🖥 **Exam Boss fights per domain** | Four domain bosses with HP bars driven by answer streaks, plus a weekly rotating raid (builds on the existing Architect Boss Raid mode); beating a boss raises a domain score only through real answers | None | 🟡 Started (A41): four domain bosses done; weekly rotating raid not built |
| G6 | 🖥 **First 60 seconds** | Open the app, answer one question before any sign-up, see the first XP animation within 30 s; placement and calibration (A24) feed the plan; the guest save prompt appears after the first win, not before | None | ✅ v1 done (A30). Missing: a time-to-first-XP measurement on a real device |
| G7 | 🖥 **Seasons and leagues** | Weekly leagues (Bronze to Cloud Guru) on the existing leaderboard, promotion and relegation, season reset, shareable result card. Replace the misleading "Top 1% of 6 learners" cohort rank with a real league position, or hide it below a minimum cohort size | Verified accounts (A22) | 🟡 Started (A39): honest cohort and one readiness number done; leagues, promotion/relegation and the share card not built |
| G8 | **Retention loop** | Streak freezes, daily-goal reminders (QStash cron plus APNs push), a home-screen widget (WidgetKit: streak and due cards), a Live Activity during a timed run | Apple Developer account | ⏳ Planned |
| G9 | **iOS platform depth** | Sign in with Apple (required alongside Google), haptics, iPad and landscape layouts, Dynamic Type, VoiceOver labels and focus order, App Intents ("Start my Daily Run" via Siri and Shortcuts), offline-first play | Apple account, Xcode | ⏳ Planned |
| G10 | 🖥 **Performance budget** | Cold start under 2 s on a mid-range iPhone, 60 fps interactions, route-level code splitting (the main bundle is large; measure with a bundle report first), audio and image preloading, Lighthouse performance and accessibility of at least 90 | None | 🟡 Started (A28, A29): first-load JS 3,821 KB to about 1,620 KB (about 437 KB gzip) and now 5 parallel, cacheable files. Measured on the production build (Playwright): desktop FCP 600 ms; cable + 2x CPU 1.2 s; iPhone 15 emulation with 4x CPU + fast 3G 4.6 s (network-bound). Next: lazy-load Firestore (only needed after sign-in), trim app code, Lighthouse, a real-device cold start |
| G11 | 🖥 **Quality gates** | Playwright visual checks at 1440 px and iPhone 15 in light and dark (the scripts used in this project become `npm run ui:check`), an axe accessibility scan, Crashlytics for crashes (firebase-crashlytics skill), event analytics for D1 and D7 retention | None | ⏳ Planned |
| G12 | **Store presence and nomination** | Five screenshots that tell the story, a 20 s preview video, polished subtitle and keywords, privacy nutrition labels, a TestFlight beta with real learners, then Apple's editorial nomination form for the launch | Apple account, D12 decision | ⏳ Planned |

**Decision that affects featuring (D12):** slot machines, loot crates and "jackpots" read as gambling to App Review and to editors, even with virtual currency. Recommended: keep the mechanics but re-skin them as skill games (no reels or casino language, no random paid rewards), or ship them behind a 17+ rating. Decide before G12.

**Suggested order, desktop today:** G1 (tokens and motion), then G2 (Daily Run, the core loop) together with G3 (sound and haptics), because they make G2 feel right; then G6 polish, G10 measurements, and G5 and G4 as content features; G7 once accounts are verified; G8, G9 and G12 when the Apple account exists. Each step ships in its own PR with before and after screenshots in light and dark.

**Definition of done for a G item:** works with keyboard and screen reader, respects reduced motion, looks right in light and dark at 1440 px and iPhone 15, no layout shift, no new console errors, and the docs and this table are updated.

---

## 🧱 Phase H: Product Foundations (planned and built 2026-12-02)

Goal: remove every App Store rejection risk and add the product basics that do not need an Apple account. Decisions by the owner: free core plus Pro subscription, re-skin gambling mechanics, Apple account not yet enrolled, foundations before more arcade features. Honest framing: being the top app or an Editors' pick is an editorial decision nobody can guarantee; this phase makes the app shippable and measurable.

| ID | Item | Result | Status |
| :---: | :--- | :--- | :---: |
| P1 | In-app account deletion (guideline 5.1.1(v)) | A32: typed-confirmation card, `DELETE /api/account`, Firestore cleanup, verified with the Auth Emulator | ✅ Done |
| P2 | Privacy policy, terms, support pages, AWS disclaimer, privacy manifest | A33: `/privacy`, `/terms`, `/support`; **owner must review the text and set `SUPPORT_EMAIL` / `LEGAL_ENTITY_NAME`** | ✅ Done (review pending) |
| P3 | D12 gambling re-skin | A31: slots off by default, Reward Chests with visible fixed contents, no random drops | ✅ Done |
| P4 | Pro subscription scaffold | A35: server entitlements, gated quotas, paywall, webhook, all off by default; purchases need the Apple account | ✅ Done (purchases pending) |
| P5 | Anonymous analytics and retention metrics | A34: allowlisted events, opt-out, `npm run metrics` | ✅ Done |
| P6 | Content accuracy and quality gate | A36: `npm run content:audit`, self-test, human fact-check list | ✅ Done (human review pending) |
| P7 | Deploy readiness (migrations, CI image build, runbook) | A37: migrations, Postgres leaderboard, Dockerfile/CI, runbook, ESM startup bug fixed; deploy itself needs the GCP project | ✅ Prepared |
| P8 | Store listing draft and screenshots | A38: listing draft with checked limits, review notes, age-rating answers, `npm run store:shots` | ✅ Done |

### Owner actions that unblock the next steps
1. Enrol in the Apple Developer Program ($99/yr) and confirm the bundle ID (placeholder `com.kudbee.cloudmaster`).
2. Review the legal text in `src/services/legalPages.ts`; set `SUPPORT_EMAIL` and `LEGAL_ENTITY_NAME`.
3. Have an AWS-certified person fact-check `docs/content-review.md` and record the review in its log.
4. Provide a GCP project and approve the Cloud Run and Cloud SQL deploy; approve `npm run firebase:rules` when ready.
5. Rotate the exposed API keys (A7); choose Pro price points after enrolment.
