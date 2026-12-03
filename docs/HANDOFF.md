# Handoff (2026-12-02)

Where the work stands, for the owner and the next agent. [ROADMAP.md](../ROADMAP.md) is authoritative for item status; [AGENTS.md](../AGENTS.md) holds the rules; [vault/NEXT.md](../vault/NEXT.md) is the ordered to-do list and [vault/sessions/](../vault/sessions/) has one note per working session.

## On `main`

PRs #1 to #15 are merged: the product tranche, sign-out reset, starting XP fix, fact-check agent, tutor quota fix, store research, fact-check report, security headers with a report-only CSP, System Status, Firestore rules tests, study days by local date, and the first question only for new learners.

No production database or backend deploy exists yet. Firestore rules in the repo are **not deployed**.

## Open draft PRs (nothing merged without the owner's yes)

| PR | Branch | Base | What | Risk |
| :--- | :--- | :--- | :--- | :--- |
| #16 | `feat/professor-sandbox` | main | Professor Cloud runs labs in the kept agent box | HIGH |
| Missions | `feat/professor-missions` | `feat/professor-sandbox` | Professor Cloud Missions, Live Box, Redis box lock, Postman tests, Inception/xAI explainers, the vault and session routine | HIGH |
| #17 | `docs/memory-sync` | main | First vault and handoff. Superseded by the Missions PR; close it after that lands | docs |

Merge order: #16, then retarget the Missions PR to main and merge it, then close #17. The Missions PR adds migration `drizzle/0002_professor_missions.sql` (two tables); production runs it with `node dist/migrate.cjs`.

## Owner decisions waiting

1. Merge #16 and the Missions PR (both HIGH RISK: new tables, account deletion, privacy text, a cloud sandbox).
2. Read the Missions and Live Box privacy text in `src/services/legalPages.ts`.
3. Rotate the SSH key pasted in chat (dev box) and the older exposed keys.
4. Pick the next idea from [vault/wiki/ideas.md](../vault/wiki/ideas.md).
5. At deploy: QStash variables, migration 0002, and the box-hygiene schedule (a cloud action).
6. Earlier items still open: real Google sign-in before enforcing the CSP, the 5 contradicted fact-check items, the Android route, deploying Firestore rules.

## Known gaps (not fixed)

- Real QStash delivery, the box model gateway (off), Inception/xAI explanations, and real Redis with several instances are not tested.
- Account-deletion cleanup failures are still silent. The live Firebase project's rules are unknown.
- Daily path steps and Reward Chest cooldowns roll over at UTC midnight.
- No real-device tests. The iOS app is unbuilt. Legal text and content are not reviewed by a human.

## Verification habits

- `npm run check` (lint, unit tests, self-tests, build); `npm run test:rules` (needs Java 21).
- `npm run dev:emulator` on a free port with `UPSTASH_REDIS_REST_URL=` empty (start it from Bash, not PowerShell), then `npm run api:test`, `tests/smoke/missions.mjs` and the other browser tests.
- Any run that uses the agent box or paid APIs needs the owner's yes first.
