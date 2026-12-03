# PRs

Live list: `docs/HANDOFF.md` in the repo, or `gh pr list`. See [[memory]] and [[architecture]].

## Merged into main (2026-12-02)

- #1 to #8: the product tranche, sign-out reset (#5), starting XP 0 (#6), fact-check agent (#7), tutor quota fix (#8).
- #9 to #15 (owner's one-time permission): store research (#9), fact-check report (#10), security headers and report-only CSP (#11), System Status (#12), Firestore rules tests (#13), study days by local date (#14), first question only for new learners (#15).
- #16 and #18 (owner's yes: "you can merge the pr's and move forward"). The scratch integration with main passed first (check, 104 unit tests, 68 rules tests, the production bundle started). The only conflict was in `.env.example` (kept both sides). Merged bottom-up: #16, then #18 retargeted to main and merged with green CI.
  - #16: Professor Cloud runs labs in the kept agent box.
  - #18: Missions, Live Box, the Redis box lock, Postman, the Inception/xAI explainers, this vault.

## Merged into main (2026-12-03)

Owner's yes: "yes merge". Checked first on the top of the stack (check with 156 unit tests, 68 rules tests, the enforced-CSP browser test 12/12 on a local production build, a secret scan of added lines). Merged bottom-up; after each merge `main` matched the PR's tree.

- #19: live tests (Redis, QStash dev server, Inception/xAI, Postman Live).
- #20: enforced CSP (**HIGH RISK**).
- #21: Labs tab, Today card, break-and-fix incidents.
- #22: Template Doctor Pro: pillar checkup, practice deploy, three template challenges.
- #23: Template Doctor AI help, off by default (**HIGH RISK**).

## Closed

- #17 `docs/memory-sync`: superseded by #18 (its vault named the agent box in a public file).

## Merged into main (2026-12-03, second batch)

Owner's yes: "you can merge what is needed", after live proof (three throwaway box runs, one Gemini call). Bottom-up with retarget.

- #24: record of the #19 to #23 merge.
- #25: War Room (**HIGH RISK**).
- #26: Command Coach, tap-to-build, check lessons.
- #27: run replay and guest tour.

## Merged into main (2026-12-03, third batch)

Owner's yes: "I want you to merge and get the main current". Bottom-up with retarget; `main` matched each merged head. Before merging, the top of the stack passed `npm run check` (195 tests) and the rules tests (68).

- #28: Blueprint page on phones.
- #29: miss to proof.
- #30: menus on phones.
- #31: Professor Cloud layout and menus; exam simulator panel follows the theme.
- #32: Service Glossary.

## Open drafts

- #33 `docs/merge-record-28-32` → main: records of #28 to #32, `docs/ARCHITECTURE.md`, `docs/BOX_PLATFORM.md` and stale-document fixes. Documentation only. Merging republishes the front end.
- #34 `sec/sandbox-hardening` → main: restricted run identity, one command validator, verified kept-box cleanup. **HIGH RISK. Merged 2026-12-03** with the owner's yes, after 24/24 checks in disposable boxes and real Redis.
- #35 `fix/privacy-sandbox-wording` → main: privacy page says which sandbox is deleted. Draft, waiting for the owner's read.
