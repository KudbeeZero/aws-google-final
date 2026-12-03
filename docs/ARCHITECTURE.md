# CloudMaster architecture (current)

**This is the one authority for how the app is built today.** Dated 2026-12-03, `main` after PR #32. What is planned lives in [BOX_PLATFORM.md](BOX_PLATFORM.md); status of each item lives in [ROADMAP.md](../ROADMAP.md); open work lives in [HANDOFF.md](HANDOFF.md).

## Deployment state

| Piece | State |
| :--- | :--- |
| Web front end | Published to Cloudflare Pages from `main`. It has no backend, so AI, labs and missions do not work there, and Google sign-in fails with `auth/unauthorized-domain` |
| Backend (Express) | **Not deployed.** Runs on a developer machine. Runbook: [deploy-cloud-run.md](deploy-cloud-run.md) |
| PostgreSQL (production) | Not created |
| Firestore rules in this repo | **Not deployed** |
| iOS shell | Not built or submitted |

## Stack

- **Web app:** React 19, Vite, Tailwind; a PWA, with a Capacitor iOS shell.
- **Server:** Express (`server.ts`). Every paid API is called from the server, so keys stay there.
- **Data:** PostgreSQL through Drizzle (progress, missions, leaderboard, analytics); Firebase Auth for sign-in; Firestore for per-user sync; browser storage for guests, XP and review schedules.
- **AI:** Gemini (tutor, question generation) and ElevenLabs (voice). Inception and xAI are backup explainers. Template Doctor AI help (DeepSeek, then xAI) is off unless `DOCTOR_AI=on`.

## Upstash

| Product | Used for | Code |
| :--- | :--- | :--- |
| Box | Sandbox labs and mission grading | `src/services/boxLab.ts`, `labScripts.ts` |
| QStash | Mission grading queue; signed hygiene job | `src/services/missionQueue.ts` |
| Redis | Rate limits, daily quotas, agent box lock, Live Box events, Doctor AI caps. Counters fall back to memory when Redis is unreachable | `src/services/rateStore.ts`, `missionEvents.ts`, `src/middleware/security.ts` |
| Vector | The tutor's knowledge base (`npm run kb:seed`) | `src/services/vectorMemory.ts`, `knowledgeBase.ts` |
| Blob | Private cache of generated audio | `src/services/audioStore.ts` |

## Sandboxes

| | Throwaway box | Agent box |
| :--- | :--- | :--- |
| Used by | Learn labs, practice deploy, template checkups | Mission grading, Professor Cloud's lab runs |
| Lifetime | Restored from the lab snapshot per run, deleted after | One kept box (`AGENT_BOX_ID`); each run gets its own folder, which the server then tries to remove. A failed removal is only logged, and the next run still uses the box |
| Network | Set to `deny-all` at restore | Set to `deny-all` at creation (not re-checked by the server) |
| Limits | 60 s per run; 3 at once per server (`BOX_LAB_MAX_CONCURRENT`) | One run at a time, behind the Redis lock; a busy or unreachable box falls back to a throwaway box |
| Leftovers | A reaper, running only while the server process runs, deletes labelled boxes older than 10 minutes | A signed hygiene job removes leftover run folders (its schedule is not created yet) |

Learner input reaches a box only as file content and the outer commands are fixed by the server. In the S3 lab the learner's lines are `aws s3` and `aws s3api` commands, run without a shell and with path and flag rules. Hardening of those rules and of box cleanup is in draft PR #34. **The path rules are not yet sufficient, on `main` or in #34:** a review on 2026-12-03 found a remaining gap. Do not deploy the backend until it is fixed and proven in a real box.

**Daily lab quota:** 15 per signed-in user, 3 on the free plan when `PRO_GATING=on`, none for guests. The quota check allows the request if the limiter itself errors.

The simulator inside the box is moto. It is not AWS; see the coverage notes in [BOX_PLATFORM.md](BOX_PLATFORM.md).

## Missions and Live Box

1. **Pick.** `pickMission` (`src/services/missions.ts`) chooses from the fixed catalogue (`src/data/missions.ts`: three build missions, three S3 incidents, three template challenges) using the learner's weakest pillar. A model never chooses.
2. **Submit.** `POST /api/labs/missions/:id/submit` validates input and stores a `mission_attempts` row.
3. **Grade.** With `QSTASH_TOKEN` and `MISSION_JOB_BASE_URL` set, a signed job grades it (flow control `parallelism=1`, 2 retries, deduplicated by attempt id). Otherwise the page calls the attempt's `/run` route. Both paths use `runMissionAttempt` and `gradeMission`.
4. **Decide.** Code decides. A model only explains failed checks, from check data, never the learner's text.
5. **Pay.** XP is paid once, on the first clear. The submitted answer is erased once graded; an attempt that is never graded can keep it.
6. **Live Box.** Up to 200 events per attempt for 10 minutes (Redis, or memory), readable only by the owner. Nothing about a run's commands or output is kept longer.

## Known gaps

- The sandbox path rules have an open gap (see Sandboxes).
- A failed agent box cleanup is not surfaced and does not stop the next run from using that box.
- A failed queue publish does not fall back to inline grading, and an interrupted grading run is not recovered. Both reproduced locally on 2026-12-03 ([BOX_PLATFORM.md](BOX_PLATFORM.md), phase 2).
- Template grading can pass work that was not repaired, in the build mission and the template challenges (phase 2).
- The in-app privacy page says a sandbox is deleted after the run. That is true of the Learn labs, not of the kept agent box used by missions and Professor Cloud.
- Lab results are not scored separately from quiz recall, and passes are not counted in readiness (phase 3).
- Account deletion does not report a failed database cleanup.
- QStash delivery to a deployed URL is untested.

## Where learning data flows

- Quiz answers feed readiness evidence; a miss creates a review card.
- Study events, including lab results, feed the shared agent memory the tutor reads.
- One readiness number is used everywhere; the forecast stays hidden until 15 evidence points.
- XP is held in the browser. The leaderboard stores a streak sent by the client, so it is not proof of skill.
