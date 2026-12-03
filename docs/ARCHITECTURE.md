# CloudMaster architecture (current)

**This is the one authority for how the app is built today.** Dated 2026-12-03, `main` after PR #34. What is planned lives in [BOX_PLATFORM.md](BOX_PLATFORM.md); status of each item lives in [ROADMAP.md](../ROADMAP.md); open work lives in [HANDOFF.md](HANDOFF.md).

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
| Box | Sandbox labs and mission grading | `src/services/boxLab.ts`, `boxIsolation.ts`, `labScripts.ts` |
| QStash | Mission grading queue; signed hygiene job | `src/services/missionQueue.ts` |
| Redis | Rate limits, daily quotas, agent box lock, Live Box events, Doctor AI caps. Counters fall back to memory when Redis is unreachable | `src/services/rateStore.ts`, `missionEvents.ts`, `src/middleware/security.ts` |
| Vector | The tutor's knowledge base (`npm run kb:seed`) | `src/services/vectorMemory.ts`, `knowledgeBase.ts` |
| Blob | Private cache of generated audio | `src/services/audioStore.ts` |

## Sandboxes

| | Throwaway box | Agent box |
| :--- | :--- | :--- |
| Used by | Learn labs, practice deploy, template checkups | Mission grading, Professor Cloud's lab runs |
| Lifetime | Restored from the lab snapshot per run, deleted after | One kept box (`AGENT_BOX_ID`), swept and checked before and after every run. A box that cannot be proved clean takes no learner work and shows as degraded in System Status |
| Network | Set to `deny-all` at restore | Set to `deny-all` at creation (not re-checked by the server) |
| Limits | 60 s per run; 3 at once per server (`BOX_LAB_MAX_CONCURRENT`) | One run at a time, behind the Redis lock; a busy, dirty or unreachable box, or an unreachable configured Redis, means a throwaway box |
| Leftovers | A reaper, running only while the server process runs, deletes labelled boxes older than 10 minutes | The sweep ends run processes and removes run folders, shared temp files and any server on the lab port. A signed hygiene job runs the same sweep (its schedule is not created yet) |

**The execution boundary** (`src/services/boxIsolation.ts`). The account the Box SDK runs commands as can use `sudo` without a password, so learner work never runs as it. Each run gets a new unprivileged user id and a folder only that id can read, with an emptied environment, a home that does not exist and a root-owned AWS CLI config. If that cannot be set up, nothing runs. Outer commands are fixed by the server, and learner input reaches a box only as file content.

**S3 lab commands.** The server (`src/lib/s3Guard.ts`, the only copy of the rules) parses and checks each `aws s3` / `aws s3api` line and sends the box argument lists, which run without a shell. These rules are the first layer, not the boundary: the AWS CLI expands variables in some file arguments after any check, which is how a review on 2026-12-03 passed the earlier rules.

**Limit of the boundary.** A run can still read the box's public system files. So boxes hold no secrets and stay offline. **Never attach secrets to a box that runs learner work** (see [BOX_PLATFORM.md](BOX_PLATFORM.md), Secrets).

Verified against real disposable boxes and real Redis on 2026-12-03 ([live-tests.md](live-tests.md)). The kept agent box itself was not exercised.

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

- The kept agent box has not run the new boundary; if it differs from the snapshot, runs fall back to throwaway boxes.
- The longest kept-box grading run (about 110 s) exceeds the QStash delivery timeout (90 s).
- A failed queue publish does not fall back to inline grading, and an interrupted grading run is not recovered. Both reproduced locally on 2026-12-03 ([BOX_PLATFORM.md](BOX_PLATFORM.md), phase 2).
- Template grading can pass work that was not repaired, in the build mission and the template challenges (phase 2).
- The in-app privacy page says a sandbox is deleted after the run. That is true of the Learn labs, not of the kept agent box used by missions and Professor Cloud. A corrected wording is in draft PR #35.
- Lab results are not scored separately from quiz recall, and passes are not counted in readiness (phase 3).
- Account deletion does not report a failed database cleanup.
- QStash delivery to a deployed URL is untested.

## Where learning data flows

- Quiz answers feed readiness evidence; a miss creates a review card.
- Study events, including lab results, feed the shared agent memory the tutor reads.
- One readiness number is used everywhere; the forecast stays hidden until 15 evidence points.
- XP is held in the browser. The leaderboard stores a streak sent by the client, so it is not proof of skill.
