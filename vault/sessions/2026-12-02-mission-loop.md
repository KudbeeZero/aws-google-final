# 2026-12-02: Mission Loop, Live Box, memory vault

Branch `feat/professor-missions` (worktree `cm-missions`), stacked on `feat/professor-sandbox` (#16). See [[NEXT]], [[decisions]], [[architecture]].

## Asked

- Tie QStash, Upstash Box, the tutor and Professor Cloud into one proprietary feature ("Professor Mission Loop").
- Use Postman for API tests, and Inception and xAI (through the server only).
- Then: the repo may stay public; test and verify the box; make the box "come alive" in the app; write ten ideas no one else has; make Obsidian the memory layer so every session is recorded and a new agent starts fully up to date; update all Markdown files.

## Built

- **Missions:** 3 fixed missions (S3, IAM, CloudFormation), picked from the weakest pillar, graded by code in the agent box, explained by Gemini (then Inception, then xAI) from check data only. XP shown up front, paid once.
- **Queue and lock:** QStash flow control (`agentbox`, parallelism 1) when configured; otherwise inline grading behind a Redis lock (`lock:agentbox`). This fixes the cross-instance race that held #16.
- **Live Box:** event list per attempt (`missionEvents.ts`), long-poll route, `LiveBox.tsx` terminal panel. Submit now returns at once; the page starts inline grading with `POST /attempts/:id/run` and watches. Attempts are claimed atomically (`started_at`, stale after 3 minutes), so a run never happens twice at once. Focus mode during a run.
- **Postman:** `postman/` collection (Contract and Live folders) and `npm run api:test`.
- **Memory layer:** this vault (NEXT, decisions, ideas, sessions), `npm run session:brief` / `session:note`, a SessionStart hook, CLAUDE.md and AGENTS.md start-here rules.
- **Privacy text** updated for Missions, the new providers and Live Box.

## Verified

- `npm run check` (lint, unit tests, content audit, build). Unit tests for missions (33) and Live Box events (12).
- Newman Contract folder: 21 requests, 27 assertions, 0 failures.
- Local end-to-end (no box): inline Live Box flow 10/10, including owner-only events, a second start skipped, learner text absent from events in that case.
- Browser test at 1440 px and iPhone 15, light and dark: 32/32; screenshots read.
- **One approved live run in the learner agent box:** wrong S3 answer failed 3 of 4 checks with a Gemini explanation; the 3 correct answers passed (60, 80, 100 XP; 6.2 s, 1.6 s, 2.6 s). Afterwards: no run folders, no mock server, no throwaway lab boxes, agent box idle, every attempt's answer cleared.
- The `aws_testing` dev box: clean install and `bun run check` pass (the Mission Loop commit; rerun after this session's commit is noted in the handoff).

## Not tested

- Real QStash, the box model gateway, Inception/xAI explanations, real Redis with several instances, Postman app import and the Live folder, real devices, real Google sign-in, live Firebase.

## Decided by the owner

See [[decisions]] (2026-12-02).

## Open

See [[NEXT]].
