# 2026-12-03: sandbox boundary

Branch `docs/merge-record-28-32`. See [[NEXT]], [[decisions]].

## Asked

- A pasted brief: fix the sandbox escape and cleanup failures, prove it in a disposable box, correct the privacy page, merge when gates pass. In the owner's words: test with the remote Redis and the Mercury (Inception) API in the box, and see if secrets can be added to the box.

## Built

- #34: a restricted user id per run (`boxIsolation.ts`), one command validator, sweep and proof for the kept box, port check in the runners, System Status shows a dirty box, missions browser test navigation fixed. Merged.
- #35 (draft): privacy wording about the kept box and interrupted grading.
- #33: documents brought up to date.

## Verified

- #34 CI: 221 passed, 68 rules tests, image build. Browser: labs 76/76, missions 32/32 (sandbox simulated).
- 24/24 checks against real disposable boxes and real Redis; Box secret behaviour and a Mercury reply in a separate box. Details in `docs/live-tests.md`. All created boxes deleted; two older boxes remain on the account (the kept agent box and one paused box this project did not create).
- Found: the Box SDK's account has passwordless sudo, so path rules alone were never a boundary.

## Not tested

- The kept agent box with the new code, late-box deletion and the reaper against the provider, QStash delivery, a deployed backend.

## Decided by the owner

- Merge #34 and #33, not #35 yet; keep the stray local database tables for now. In [[decisions]].

## Mistake or friction

- The #34 description and commit explained the gap publicly shortly before the fix merged (no deployed backend).
- A safety check blocked an edit script that quoted an old cleanup command with a variable path; the edits were made with the file editor and the new sweep uses literal paths only.

## Open

- #35. Queue and grading reliability PR (next). One mission run on the kept box (needs a yes). See [[NEXT]].

## Git at the time of writing

Commits (last 18 hours):
```
45c66eb Merge remote-tracking branch 'origin/main' into docs/merge-record-28-32
33b6f51 Merge pull request #34 from KudbeeZero/sec/sandbox-hardening
425fcdd sec(labs): run learner work as a restricted identity and verify kept-box cleanup
cf7f526 docs: record the readiness review: #34 not ready, reproduced bugs, kept box wording
8ac9dd2 docs: one architecture authority, the Box platform plan, and stale statements fixed
55bd656 sec(labs): keep sandbox commands inside the run folder and tighten box cleanup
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
```
Uncommitted:
```
M AGENTS.md
 M ROADMAP.md
 M docs/ARCHITECTURE.md
 M docs/BOX_PLATFORM.md
 M docs/HANDOFF.md
 M docs/live-tests.md
 M vault/NEXT.md
 M vault/wiki/decisions.md
 M vault/wiki/prs.md
?? .agents/
?? .codex/
?? agent_memory/
```
