# 2026-12-02: merge and live tests

Branch `test/live-integrations`, draft PR #19. See [[NEXT]], [[decisions]].

## Asked

- "you can merge the pr's and move forward", then work through the "Not tested" list (real QStash, the box model gateway, Inception/xAI, real Redis with several servers, the Postman app and Live folder, real phones and Google sign-in), keep every memory layer and Markdown file updated, and follow and record the workflow.

## Built

- **Merged #16 and #18; closed #17.** Order: a scratch integration with main first (keeping both sides of the `.env.example` conflict), then #16, then #18 retargeted to main, re-merged with main, CI green, merged.
- `scripts/redis-live-test.ts` (`npm run redis:live-test`): 6 processes against real Upstash Redis; `test:redislive:*` keys only, removed afterwards.
- `scripts/explainer-live-test.ts` (`npm run explainer:live-test`): one real Inception and one real xAI explanation with the production prompt.
- `tests/smoke/queue-live.mjs`: two learners at once through the QStash queue (dev server), checks no overlapping box runs.
- `npm run api:test:live` (Postman Live folder).
- `missionExplainPrompt` / `MISSION_EXPLAIN_SYSTEM` moved from `server.ts` into `src/services/missions.ts`, with a unit test that learner text never reaches the prompt.
- `docs/live-tests.md`: how to run each live test, the results, and the owner's Google sign-in and phone checklist.

## Verified

- Scratch integration (main + #16 + #18): `npm run check` exit 0 (104 tests), `npm run test:rules` 68/68, `node dist/server.cjs` started (database connected, AI configured). The final #18 tree was identical to the verified scratch tree. CI on #18: checks, image and Cloudflare Pages passed.
- Redis live: 16/16. One lock winner out of 6; TTL takeover; a late holder cannot release; 30 concurrent appends to a 20-item list gave indexes 0 to 19 exactly once; the list expires; no keys left.
- Explainers: Inception `mercury-3` 1.3 s (4 sentences), xAI Grok 1.0 s (3 sentences); no full solution, but both named the commands to use.
- Queue (official QStash dev server 2.44.2, local): 8/8. Both submits 202 via qstash; inline `/run` 409; signed jobs delivered and verified; both passed (80 XP each); box runs did not overlap; answers cleared in the database.
- Postman Live 8/8; Contract in queue mode 27/27. Real QStash token: `GET /v2/schedules` 200.
- Box afterwards: 0 run folders, no mock server, 0 throwaway boxes. All test servers stopped (ports 3011, 8089, 9099 free).
- After the edits: `npm run check` exit 0 (105 tests) from an uppercase `C:\` working directory.

## Not tested

- QStash delivery to a deployed URL (needs the Cloud Run deploy).
- The box model gateway (off).
- Real phones and real Google sign-in (the owner's checklist is in `docs/live-tests.md`).

## Decided by the owner

- Merge #16 and #18 and move forward; work through the not-tested list (taken as the OK for 3 agent-box runs and 2 small paid calls). Recorded in [[decisions]].

## Lessons

- On Windows, vitest fails in every file when the working directory's drive letter is lowercase (`c:\...`, the Bash tool's VS Code path): it loads itself twice. Run it from PowerShell (`C:\...`). It looks like a broken `node_modules`, but reinstalling does not help.
- `process.exit()` right after fetch calls can crash Node on Windows (libuv `UV_HANDLE_CLOSING` assertion); set `process.exitCode` instead.
- The Auth Emulator (port 9099) can outlive `dev:emulator` when the parent is stopped; check and stop it.
- npm blocks `@upstash/qstash-cli`'s postinstall. It only downloads the official binary from `artifacts.upstash.com`; run `install.js` by hand in a scratch folder.

## Open

- See [[NEXT]]: merge the live-tests PR (#19), Google sign-in and phone checks by the owner, then deploy.

## Git at the time of writing

Commits (last 18 hours):
```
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
b7a3cff Merge pull request #15 from KudbeeZero/fix/first-win-once
da60372 Merge pull request #14 from KudbeeZero/fix/study-days
c3f6165 Merge pull request #13 from KudbeeZero/test/full-suite
1e95063 Merge pull request #12 from KudbeeZero/feat/system-status
ae2cfe0 feat(tutor): Professor Cloud runs sandbox labs in a long-lived agent box
4ae6c29 fix(onboarding): show the first question only to brand-new learners
2bf4c43 fix(streak): reset today's minutes each day, key the log by local date, remove invented chart data
e4f1796 fix(deletion)!: remove confidence snapshots and profile docs on reset and account deletion; add Firestore rules tests
95eb11b feat(status): System Status with free cached probes, public ok/degraded/down view, honest sync state
```
Uncommitted:
```
M AGENTS.md
 M README.md
 M ROADMAP.md
 M docs/HANDOFF.md
 M package.json
 M server.ts
 M src/services/missions.ts
 M tests/unit/missions.test.ts
 M vault/NEXT.md
 M vault/wiki/decisions.md
 M vault/wiki/prs.md
?? agent_memory/
?? docs/live-tests.md
?? scripts/explainer-live-test.ts
?? scripts/redis-live-test.ts
?? tests/smoke/queue-live.mjs
```
