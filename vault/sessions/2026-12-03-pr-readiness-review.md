# 2026-12-03: pr readiness review

Branch `docs/merge-record-28-32`. See [[NEXT]], [[decisions]].

## Asked

- A pasted brief: final readiness review of #33 and #34 before any merge decision, and an audit of the queue and grading bugs. No merge, deploy, agent box use or spend.

## Built

- Documents only, on #33: corrected claims about #34, the agent box cleanup, the reaper, stored answers and the kept box.

## Verified

- #34 locally: npm run check (208 passed, 1 Python test skipped), rules tests (68). Browser: labs 76/76; missions 32/32 after updating its navigation to the Labs tab in a temporary copy.
- **#34 is not ready:** review found a remaining gap in the sandbox path rules (local guard probe plus the published AWS CLI source; no box run). Details are kept out of this public repo until fixed.
- A failed agent box cleanup does not stop the next run from using the box (simulated box).
- Reproduced locally: failed queue publish leaves the attempt queued; a server killed mid-grade leaves it running; both keep the answer. Template grading passed unrepaired input (cfn-lint result assumed).

## Not tested

- No real box, QStash, Redis or AI call. cfn-lint was not run (no Python here).

## Mistake

- The migration script reads `SQL_PORT`, not `PGPORT`, so a test migration created the app's tables (14, all empty) and the migration record in the local PostgreSQL server's default `postgres` database on 5432. The app's own database was not used. Left in place for the owner to decide.

## Decided by the owner

- Nothing new.

## Open

- Fix for the path-rule gap and cleanup handling (needs a go-ahead), then a throwaway box run (needs a yes). See [[NEXT]].

## Git at the time of writing

Commits (last 18 hours):
```
8ac9dd2 docs: one architecture authority, the Box platform plan, and stale statements fixed
c3da493 docs: record the merge of #28 to #32
94e10e0 Merge pull request #32 from KudbeeZero/feat/service-glossary
88775d4 Merge pull request #31 from KudbeeZero/feat/professor-layout
889ce21 Merge pull request #30 from KudbeeZero/fix/practice-phone-menu
14318a7 Merge pull request #29 from KudbeeZero/feat/miss-to-proof
8af2ab4 Merge pull request #28 from KudbeeZero/fix/blueprint-phone-header
dc50cb1 feat(glossary): rebuild the Service Glossary with 38 services, comparisons, lab links and a self test
5c1e87c docs: record the Professor Cloud layout and analysis panel fixes
0b35422 fix(simulator): make the analysis panel follow light and dark
a0bd517 fix(professor): lay out replies in blocks, give each answer choice its own button, rebuild the phone menus
68862f2 fix(ui): show every menu choice on phones across Learn, Practice, Progress and Tutor
7e3df3f feat(labs): offer the lab that proves a missed answer
b3f3050 fix(blueprint): show every section on phones and shorten the page header
0cd2541 Merge pull request #27 from KudbeeZero/feat/labs-replay
2ad366a Merge pull request #26 from KudbeeZero/feat/labs-coach
535a461 Merge pull request #25 from KudbeeZero/feat/war-room
34815e7 Merge pull request #24 from KudbeeZero/docs/merged-19-23
7680d46 feat(labs): guest tour from a real recorded run, and live proof of the replay
7968479 feat(labs): replay a run and show which command turned each check green
```
Uncommitted:
```
M AGENTS.md
 M ROADMAP.md
 M docs/ARCHITECTURE.md
 M docs/BOX_PLATFORM.md
 M docs/HANDOFF.md
 M docs/app-store/listing.md
 M docs/app-store/privacy-labels.md
 M vault/NEXT.md
 M vault/wiki/prs.md
?? .agents/
?? .codex/
?? agent_memory/
```
