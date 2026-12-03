# Handoff (2026-12-03)

Where the work stands, for the owner and the next agent. [ROADMAP.md](../ROADMAP.md) is authoritative for item status; [AGENTS.md](../AGENTS.md) holds the rules; [vault/NEXT.md](../vault/NEXT.md) is the ordered to-do list and [vault/sessions/](../vault/sessions/) has one note per working session.

## On `main`

PRs #1 to #16 and #18 to #32 are merged. That covers:

- The product tranche, sign-out reset, the starting XP fix and the fact-check agent.
- The tutor quota fix and the store research.
- The fact-check report, security headers and an enforced CSP (#20), and System Status.
- Firestore rules tests, study days by local date, and the first question only for new learners.
- **#16**: Professor Cloud runs labs in the kept agent box.
- **#18**: Professor Cloud Missions, Live Box, the Redis box lock, the Postman tests, the Inception/xAI explainers, and the vault with its session routine.
- **#19 to #23**: live tests, the Labs tab and break-and-fix incidents, Template Doctor Pro, and Template Doctor AI help (off unless `DOCTOR_AI=on`).
- **#24 to #27**: War Room and the lab teaching layer (command help, run replay, guest tour).
- **#28 to #32**: phone layout across the app, miss to proof, Professor Cloud replies and menus, the 38-entry Service Glossary.

PR #17 was closed (superseded by #18).

## Open drafts

- **#33**: documentation, including [ARCHITECTURE.md](ARCHITECTURE.md) and [BOX_PLATFORM.md](BOX_PLATFORM.md).
- **#34 merged** (sandbox boundary), verified in disposable boxes and real Redis. **#35** (draft): privacy wording, waiting for the owner's read. Next: queue and grading reliability.

**Every merge to `main` publishes the web front end** to Cloudflare Pages (`aws-google-final.pages.dev`). There is no backend behind it, so `/api` features do not work there.

No production database or backend deploy exists yet. Firestore rules in the repo are **not deployed**. Migration `drizzle/0002_professor_missions.sql` must run at deploy (`node dist/migrate.cjs`).

## Owner decisions waiting

1. One Google sign-in with the enforced CSP ([live-tests.md](live-tests.md)); #20 merged without a recorded one.
2. Template Doctor AI help: one more live fix to confirm the "no deletion rules" prompt, then decide whether to switch it on.
3. Read the privacy text in `src/services/legalPages.ts`.
4. Rotate the older exposed keys. The pasted dev-box SSH key is deferred to production (owner decision).
5. Pick the next idea from [vault/wiki/ideas.md](../vault/wiki/ideas.md). Break-and-fix incidents and miss to proof are built.
6. Deploy (roadmap step 4):
   - Cloud Run and Cloud SQL, migration 0002, the QStash variables (`MISSION_JOB_BASE_URL` = the Cloud Run URL), and the box-hygiene schedule.
   - Each of these is a cloud action and needs a yes.
   - After the deploy, rerun the queue test against the real QStash.
7. Earlier items still open: the 5 contradicted fact-check items, the Android route, deploying Firestore rules.

## Known gaps (not fixed)

- QStash delivery to a deployed URL and the box model gateway (off) are untested. The queue was tested with the official local QStash dev server.
- Account-deletion cleanup failures are still silent. The live Firebase project's rules are unknown.
- Daily path steps and Reward Chest cooldowns roll over at UTC midnight.
- The iOS app is unbuilt. Legal text and content are not reviewed by a human.

## Verification habits

- `npm run check` (lint, unit tests, self-tests, build), run from an uppercase `C:\` working directory on Windows; `npm run test:rules` (needs Java 21).
- `npm run dev:emulator` on a free port with `UPSTASH_REDIS_REST_URL=` empty (start it from Bash, not PowerShell), then `npm run api:test`, `tests/smoke/missions.mjs` and the other browser tests.
- Live tests: [live-tests.md](live-tests.md). Any run that uses the agent box or paid APIs needs the owner's yes first.
