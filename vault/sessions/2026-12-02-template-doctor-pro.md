# 2026-12-02: template doctor pro

Branch `feat/template-doctor-pro`. See [[NEXT]], [[decisions]].

## Asked

- "Template Doctor needs a pro upgrade", with a coding agent on the Upstash Linux box and ten proprietary ideas for all of Cloud Labs.
- Then: use the DeepSeek and xAI APIs instead of Claude Code; check what can be changed on Upstash Box (API, MCP servers, skills).

## Built

- Plan approved ([[cloud-labs]]); Box research written up ([[box-capabilities]]).
- Phase 1 of Template Doctor Pro: pillar checkup from fixed rules, what changed since the last checkup, practice deploy into a mock AWS, three template challenges (260 XP), two new routes tests.

## Verified

- `npm run lint`, 126 unit tests, content audit and build.
- Runner scripts on this machine with real cfn-lint and moto: each challenge fails sick and passes healed; the mock created each healed stack.
- `tests/smoke/labs.mjs` 32/32 (simulated sandbox), Postman Contract 29/29, two screenshots read.
- Two read-only listing commands in the development box (it woke up); box and snapshot lists through the connector. Nothing on any box was changed.

## Not tested

- The new runners inside an Upstash box (needs the owner's yes).
- Any DeepSeek or xAI call; the model ids and prices are from their docs only.

## Decided by the owner

- Template Doctor Pro first; DeepSeek and xAI instead of Claude Code; no open internet for learner sandboxes; plan approved.

## Open

- Yes needed: one live practice-deploy run; one tiny call to each model provider before phase 2.
- Noticed, not changed: after a failed lab the agent nudge pop-up covers part of the screen on phones.

## Git at the time of writing

Commits (last 18 hours):
```
f3a050e feat(labs): Template Doctor Pro: pillar checkup, practice deploy and three template challenges
d973fbe fix(labs): make a finished or look-only sandbox run unmistakable
ba4cf3a docs: record the Labs work, live results and the On Call master feature proposal
f80f2cd feat(labs): Cloud Labs tab, Today card and three break-and-fix incidents
a513b76 docs: record CSP preview results and the public site's unauthorized sign-in domain
c20e6e3 feat(security)!: enforce the Content Security Policy; allow the font host the service worker fetches
924017e docs: record owner's mobile and sign-in results, key decision, and Pages publishing on merge
2e4bab1 docs: name the live-tests PR (#19) in the handoff and vault
3042bfe test: live checks for Redis lock, QStash queue, Inception/xAI and Postman Live
75a472a Merge pull request #18 from KudbeeZero/feat/professor-missions
a51b2b1 Merge remote-tracking branch 'refs/remotes/origin/main' into feat/professor-missions
e905016 Merge pull request #16 from KudbeeZero/feat/professor-sandbox
097aebb docs(vault): record the dev-box check and PR #18 in the session note
62ac7c0 docs: name the Missions PR (#18) in the handoff, vault and AGENTS
d5e00ec feat(missions): Live Box, atomic grading claim, Obsidian memory vault and session routine
b4f4e82 feat(missions): Professor Cloud Missions graded in the sandbox, queued through QStash
67c2115 Merge pull request #11 from KudbeeZero/sec/headers-csp-report-only
9c75af0 Merge remote-tracking branch 'origin/main' into sec/headers-csp-report-only
3c4e7dc Merge pull request #10 from KudbeeZero/feat/fact-check-full
97f3711 Merge pull request #9 from KudbeeZero/docs/store-research
```
Uncommitted:
```
M AGENTS.md
 M ROADMAP.md
 M docs/live-tests.md
 M vault/NEXT.md
 M vault/wiki/decisions.md
 M vault/wiki/master-feature.md
 M vault/wiki/prs.md
?? agent_memory/
?? vault/wiki/box-capabilities.md
?? vault/wiki/cloud-labs.md
```
