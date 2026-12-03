# PRs

Live list: `docs/HANDOFF.md` in the repo, or `gh pr list`. See [[memory]] and [[architecture]].

## Merged into main (2026-12-02)

- #1 to #8: the product tranche, sign-out reset (#5), starting XP 0 (#6), fact-check agent (#7), tutor quota fix (#8).
- #9 to #15 (owner's one-time permission): store research (#9), fact-check report (#10), security headers and report-only CSP (#11), System Status (#12), Firestore rules tests (#13), study days by local date (#14), first question only for new learners (#15).

## Open drafts

- **#16** `feat/professor-sandbox` → main. Professor Cloud runs labs in the kept agent box. HIGH RISK. Held: its in-process lock was not safe across server instances. The Redis lock that fixes this is in the Missions PR below.
- **#17** `docs/memory-sync` → main. The first vault, handoff and CLAUDE.md. Held: it named the agent box in a public file. Superseded by the Missions PR, which carries the vault without box ids; close #17 once that lands.
- **Missions PR** `feat/professor-missions` → `feat/professor-sandbox` (stacked on #16). Professor Cloud Missions, Live Box, the Redis box lock, Postman tests, Inception/xAI explainers, this vault and the session routine. HIGH RISK (new tables, account deletion, privacy text). PR number: see `docs/HANDOFF.md`.

Merge order when the owner says yes: #16, then the Missions PR (retarget it to main after #16 merges), then close #17.
