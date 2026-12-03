# 2026-12-03: blueprint header

Branch `fix/blueprint-phone-header`. See [[NEXT]], [[decisions]].

## Asked

- "fix the header and menue on the blueprint page".

## Built

- Learn section menu two by two on phones; shorter header card; playlist and quests fold; smaller chapter cards; top bar fits 320 px.

## Verified

- npm run check (182 tests); tests/smoke/blueprint.mjs 31/31; screenshots read.

## Not tested

- Real phones.

## Decided by the owner

- Nothing new.

## Open

- Merge decision. The Practice section menu has the same sideways layout (not changed).

## Git at the time of writing

Commits (last 18 hours):
```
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
ba4cf3a docs: record the Labs work, live results and the On Call master feature proposal
```
Uncommitted:
```
M ROADMAP.md
 M src/App.tsx
 M src/components/BlueprintLessonView.tsx
 M src/components/HubWorkspaces.tsx
 M vault/wiki/prs.md
?? .agents/
?? .codex/
?? agent_memory/
?? tests/smoke/blueprint.mjs
```
