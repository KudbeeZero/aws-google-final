# Handoff (2026-12-02)

Where the work stands, for the owner and the next agent. [ROADMAP.md](../ROADMAP.md) is authoritative for item status; [AGENTS.md](../AGENTS.md) holds the rules; [vault/NEXT.md](../vault/NEXT.md) is the ordered to-do list and [vault/sessions/](../vault/sessions/) has one note per working session.

## On `main`

PRs #1 to #16 and #18 are merged. That covers:

- The product tranche, sign-out reset, the starting XP fix and the fact-check agent.
- The tutor quota fix and the store research.
- The fact-check report, security headers with a report-only CSP, and System Status.
- Firestore rules tests, study days by local date, and the first question only for new learners.
- **#16**: Professor Cloud runs labs in the kept agent box.
- **#18**: Professor Cloud Missions, Live Box, the Redis box lock, the Postman tests, the Inception/xAI explainers, and the vault with its session routine.

PR #17 was closed (superseded by #18).

**Every merge to `main` publishes the web front end** to Cloudflare Pages (`aws-google-final.pages.dev`). There is no backend behind it, so `/api` features do not work there.

No production database or backend deploy exists yet. Firestore rules in the repo are **not deployed**. Migration `drizzle/0002_professor_missions.sql` must run at deploy (`node dist/migrate.cjs`).

## Open draft PRs

| PR | Branch | What | Risk |
| :--- | :--- | :--- | :--- |
| #19 | `test/live-integrations` | Live tests (Redis, QStash dev server, Inception/xAI, Postman Live), `docs/live-tests.md`, the explainer prompt moved into `missions.ts` with a unit test | low (tests and docs; one small refactor) |
| #21 | `feat/incident-labs` (stacked on #20) | Labs tab, Today card, three break-and-fix incidents, `vault/wiki/master-feature.md` | medium (new sandbox setup commands, new navigation) |
| #20 | `sec/csp-enforce` (stacked on #19) | Enforce the CSP, add `fonts.gstatic.com` to `connect-src`, `tests/smoke/csp.mjs` | **HIGH RISK**: can block sign-in or assets; merging publishes it to the public front end |

## Owner decisions waiting

1. Review and merge the live-tests PR (#19).
2. Done 2026-12-02: the owner reports mobile and Google sign-in work. Before merging #20: one Google sign-in with enforcement on ([live-tests.md](live-tests.md)).
3. Read the Missions and Live Box privacy text in `src/services/legalPages.ts`.
4. Rotate the older exposed keys. The pasted dev-box SSH key is deferred to production (owner decision).
5. Pick the next idea from [vault/wiki/ideas.md](../vault/wiki/ideas.md). Recommended: Break-and-Fix Incidents or Miss → Prove.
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
