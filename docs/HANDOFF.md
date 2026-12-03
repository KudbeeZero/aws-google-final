# Handoff (2026-12-02)

Where the work stands, for the owner and the next agent. [ROADMAP.md](../ROADMAP.md) is authoritative for item status; [AGENTS.md](../AGENTS.md) holds the rules.

## On `main`

PRs #1 to #8 are merged:
- sign-out reset to onboarding and custom-card ownership (#5);
- starting XP fix (#6);
- the fact-check agent (#7);
- the tutor quota fix (#8);
- the earlier product tranche.

No production database or backend deploy exists yet. Firestore rules in the repo are **not deployed**.

## Open draft PRs (nothing merged without the owner's yes)

| PR | Branch | Base | What | Risk |
| :--- | :--- | :--- | :--- | :--- |
| #9 | `docs/store-research` | main | Google Play and Microsoft Store requirements; recommends a Trusted Web Activity first | docs |
| #10 | `feat/fact-check-full` | main | 31 content items checked: 16 supported, 10 unclear, 5 contradicted; none verified by a human | content |
| #11 | `sec/headers-csp-report-only` | main | Security headers and a report-only CSP | HIGH |
| #12 | `feat/system-status` | main | System Status page (ok/degraded/down), honest sync indicator | low |
| #13 | `test/full-suite` | #12 | Firestore rules tests (68), deletion cleanup fixes | HIGH |
| #14 | `fix/study-days` | #13 | Streaks and minutes keyed by local date, no invented chart data | low |
| #15 | `fix/first-win-once` | #14 | "Try one real exam question" only for brand-new learners | low |
| #16 | `feat/professor-sandbox` | #15 | Professor Cloud runs labs in a kept Upstash Box | HIGH |
| this | `docs/memory-sync` | main | This handoff, the Obsidian vault, CLAUDE.md, refreshed AGENTS snapshot | docs |

Merge order: the stack bottom-up (#12 → #16). #9, #10, #11 and this PR are independent. #11 and #12 touch some of the same files, so the second one merged may need a small conflict fix.

## Owner decisions waiting

1. Merge the drafts above.
2. Retest real Google sign-in on the CSP build (#11) before enforcing the CSP.
3. Review the 5 contradicted fact-check items in #10.
4. Pick the Android route (#9 recommends a Trusted Web Activity).
5. Deploy Firestore rules? This needs an explicit yes. The `profile` delete fix only works after a deploy.
6. Obsidian: open `vault/` as a vault. To use the official CLI (`Obsidian.com`, shipped with Obsidian 1.15.1), turn on the command-line setting in Obsidian; it only works while the app is running.
7. The agent box `decent-pig-15312` is kept on purpose. Delete it only with `npm run box:agent -- --delete --yes` (#16).

## Known gaps (not fixed)

- Account-deletion cleanup failures are still silent.
- The live Firebase project's rules are unknown.
- Daily path steps and Reward Chest cooldowns roll over at UTC midnight.
- Unverified email accounts cannot write to Firestore under the current rules.
- No real-device tests. The iOS app is unbuilt.
- Legal text and content are not reviewed by a human.
- Exposed keys are not rotated.

## Verification habits

Run these before calling a change done:
- `npm run check` (lint, unit tests, self-tests, build);
- `npm run test:rules` (needs Java 21);
- `npm run test:browser` against `npm run dev:emulator`;
- `npm run smoke`.

Run test servers with `UPSTASH_REDIS_REST_URL=` empty so tests don't use real quotas. Remove test accounts afterwards.
