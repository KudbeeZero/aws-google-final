# 2026-12-02: doctor verified fix

Branch `feat/doctor-verified-fix`. See [[NEXT]], [[decisions]].

## Asked

- "next build steps the doctor is working": continue Template Doctor Pro.

## Built

- Phase 2 of [[cloud-labs]]: Fix it with AI and three hint tiers (DeepSeek, then xAI), off unless `DOCTOR_AI=on`.
- `patchJudge.ts` decides what counts as proven; per-user daily count and shared daily dollar cap in Redis, fail closed; privacy text names both providers.

## Verified

- `npm run check` passes (155 unit tests, content audit, build).
- Real cfn-lint on this machine: a template that silences the linter shows 0 errors and is still rejected; a resource switched off by a condition is rejected.
- `tests/smoke/labs.mjs` 42/42 (sandbox and AI simulated, desktop and dark phone); screenshots read.
- Postman Contract 31 assertions, 0 failures; signed-in AI requests return 503 while off.

## Not tested

- **Any real DeepSeek or xAI call**: model ids, prices and reply shape are unconfirmed.
- Anything inside an Upstash box.
- The Redis counters against the real database for this feature.

## Decided by the owner

- Continue with the next build step (see [[decisions]]).

## Open

- Yes needed for the live test in `docs/live-tests.md`.
- Known limits: the proof does not show the template still does what its author meant; the challenge-copy refusal matches resource names only; the AI is held to every rule, including arm64 and versioning.
- The agent nudge pop-up covers part of the AI panel on phones (older behaviour, not changed).

## Git at the time of writing

Commits (last 18 hours):
```
8368369 docs: record the Cloud Labs plan, Box research and Template Doctor Pro phase 1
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
```
Uncommitted:
```
M .env.example
 M postman/cloudmaster-missions.postman_collection.json
 M server.ts
 M src/components/TemplateDoctorPro.tsx
 M src/data/missions.ts
 M src/lib/templateReview.ts
 M src/services/boxLab.ts
 M src/services/legalPages.ts
 M src/services/rateStore.ts
 M tests/smoke/labs.mjs
?? agent_memory/
?? src/components/DoctorAi.tsx
?? src/lib/lineDiff.ts
?? src/lib/patchJudge.ts
?? src/services/doctorModels.ts
?? tests/unit/doctorModels.test.ts
```

## Later the same day: live test

- Owner chose "Run the live test". Results are in `docs/live-tests.md`: sandbox checkup, practice deploy, and a hint plus proven fix from each provider; no boxes left over.
- Both fixes added object deletion. Changed: prompt asks for transitions, the verdict lists new deletions, the screen warns. Verified with unit tests (156) and the simulated screen test (44/44); not re-run against a model.
- The lab quota (15 a day) blocked the owner while testing; the local server was restarted with 100. No code or `.env` change.
