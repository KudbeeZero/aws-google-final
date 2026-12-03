# 2026-12-03: miss to proof

Branch `feat/miss-to-proof`. See [[NEXT]], [[decisions]].

## Asked

- "what is the next phase", then "miss to proof".

## Built

- A wrong answer (question bank, exam simulator, Daily Run end screen) offers a lab; the lab shows the miss, marks a passed run proven and leads back to the same question. Fixed hand-checked list: 7 questions, 5 labs (`src/data/missToProof.ts`).
- Found while testing, fixed: a double tap on Next skipped a Daily Run question (blank window on the last one); jumping into a lab scrolled the whole document and pushed the top bar off screen (War Room buttons too); an agent pop-up covered the offer.

## Verified

- npm run check (184 tests); tests/smoke/proof.mjs 48/48, warroom.mjs 57/57, labs.mjs 76/76 (sandbox and AI simulated, Auth Emulator); phone screenshots read. (commands run and their results; screenshots read)

## Not tested

- A real sandbox run from this path, real phones, questions served by a cloud database.

## Decided by the owner

- Build miss to proof (in [[decisions]]).

## Open

- Merge decision for #28 and the stacked PR. Labs with no listed question: open bucket, deletes cannot be undone, wide-open website, logs kept forever.

## Git at the time of writing

Commits (last 18 hours):
```
b3f3050 fix(blueprint): show every section on phones and shorten the page header
0cd2541 Merge pull request #27 from KudbeeZero/feat/labs-replay
2ad366a Merge pull request #26 from KudbeeZero/feat/labs-coach
535a461 Merge pull request #25 from KudbeeZero/feat/war-room
34815e7 Merge pull request #24 from KudbeeZero/docs/merged-19-23
7680d46 feat(labs): guest tour from a real recorded run, and live proof of the replay
7968479 feat(labs): replay a run and show which command turned each check green
7e5a3b7 feat(labs): explain every command, teach every check, and build lines by tapping
59e309c feat(workforce)!: replace the Swarm Council with a War Room built on real evidence
5dba22f docs: record the merge of #19 to #23
1f77329 Merge pull request #23 from KudbeeZero/feat/doctor-verified-fix
7de7545 Merge pull request #22 from KudbeeZero/feat/template-doctor-pro
ab13552 Merge pull request #21 from KudbeeZero/feat/incident-labs
b961edd Merge pull request #20 from KudbeeZero/sec/csp-enforce
74de5ec Merge pull request #19 from KudbeeZero/test/live-integrations
86a16ff fix(labs): ask AI fixes not to delete data, warn when they do, and record the live test
0107906 feat(labs)!: Template Doctor AI help: sandbox-proven fixes and tiered hints (off by default)
8368369 docs: record the Cloud Labs plan, Box research and Template Doctor Pro phase 1
f3a050e feat(labs): Template Doctor Pro: pillar checkup, practice deploy and three template challenges
d973fbe fix(labs): make a finished or look-only sandbox run unmistakable
```
Uncommitted:
```
M src/App.tsx
 M src/components/AIQuestionBankView.tsx
 M src/components/DailyRun.tsx
 M src/components/ProfessorMissions.tsx
 M src/components/TrickQuestionSimulator.tsx
 M src/lib/openRequests.ts
?? .agents/
?? .codex/
?? agent_memory/
?? src/components/ProofBanner.tsx
?? src/components/ProofOffer.tsx
?? src/data/missToProof.ts
?? tests/smoke/proof.mjs
?? tests/unit/missToProof.test.ts
```
