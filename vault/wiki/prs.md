# PRs

Live list: `docs/HANDOFF.md` in the repo, or `gh pr list`. See [[memory]] and [[architecture]].

## Merged into main (2026-12-02)

- #1 to #8: the product tranche, sign-out reset (#5), starting XP 0 (#6), fact-check agent (#7), tutor quota fix (#8).
- #9 to #15 (owner's one-time permission): store research (#9), fact-check report (#10), security headers and report-only CSP (#11), System Status (#12), Firestore rules tests (#13), study days by local date (#14), first question only for new learners (#15).
- #16 and #18 (owner's yes: "you can merge the pr's and move forward"). The scratch integration with main passed first (check, 104 unit tests, 68 rules tests, the production bundle started). The only conflict was in `.env.example` (kept both sides). Merged bottom-up: #16, then #18 retargeted to main and merged with green CI.
  - #16: Professor Cloud runs labs in the kept agent box.
  - #18: Missions, Live Box, the Redis box lock, Postman, the Inception/xAI explainers, this vault.

## Closed

- #17 `docs/memory-sync`: superseded by #18 (its vault named the agent box in a public file).

## Open drafts

- **Template Doctor AI help** `feat/doctor-verified-fix` → `feat/template-doctor-pro`: Fix it with AI and hints (DeepSeek, xAI), off by default. **HIGH RISK** (data to a new provider, paid calls).
- **Template Doctor Pro** `feat/template-doctor-pro` → `feat/incident-labs`: pillar checkup, practice deploy, three template challenges. Medium risk (new sandbox runners).
- **#19** `test/live-integrations` → main: the live tests (Redis, QStash dev server, Inception/xAI, Postman Live), `docs/live-tests.md`, `missionExplainPrompt` with a unit test. Low risk.
- **#21** `feat/incident-labs` → `sec/csp-enforce`: Labs tab, Today card, break-and-fix incidents. Medium risk (new grading setup in the sandbox).
- **#20** `sec/csp-enforce` → `test/live-integrations`: enforce the CSP, font host fix, browser test. **HIGH RISK** (sign-in and assets; a merge publishes it).
