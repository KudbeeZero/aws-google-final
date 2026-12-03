# Architecture

See [[memory]] for decisions, [[decisions]] for the owner's dated choices and [[prs]] for open work.

## Stack

- **Web app:** React 19, Vite and Tailwind. It is a PWA, and Cloudflare Pages builds it from `main`.
- **Server:** Express (`server.ts`) proxies every paid API, so keys stay server-side.
- **Data:**
  - Postgres through Drizzle holds progress, the leaderboard and analytics.
  - Firebase Auth handles sign-in.
  - Firestore holds per-user sync documents, under `firestore.rules`.
- **AI:** Gemini (tutor, question generation) and ElevenLabs (voice). DeepSeek is used only by the report-only fact-check script.
- **Native:** a Capacitor iOS shell exists but is unbuilt. Android is planned as a Trusted Web Activity (#9).

## Upstash: what is used and how

| Product | Used for | Where |
| :--- | :--- | :--- |
| Redis | Rate limits and daily quotas, shared across servers. Falls back to memory if unreachable | `src/services/rateStore.ts`, `src/middleware/security.ts` |
| Vector | The tutor's knowledge base: study content is seeded (`npm run kb:seed`) and retrieved to ground answers | `src/services/vectorMemory.ts`, `knowledgeBase.ts` |
| Blob | Cache of generated voice and podcast audio, behind a local disk cache; the bucket is private (signed URLs) | `src/services/audioStore.ts`, `src/lib/blob.ts` |
| Box | Sandbox labs: S3 Lab (mock S3 via moto), IAM Policy Linter, Template Doctor (cfn-lint) | `src/services/boxLab.ts` |
| QStash | Grading queue for Missions: flow-control key `agentbox`, parallelism 1, so only one run uses the agent box across all servers. On only when `QSTASH_TOKEN` and `MISSION_JOB_BASE_URL` are set | `src/services/missionQueue.ts` |

### Box in detail

- **Snapshot:** `npm run box:snapshot` builds one image with the lab tools. `BOX_LAB_SNAPSHOT_ID` points to it.
- **Learner labs** (Learn tab): every run restores the snapshot into a fresh box with no network and deletes the box afterwards. They are labelled `cloudmaster-lab`, and a reaper removes any older than 10 minutes.
- **Professor Cloud's agent box** (#16):
  - One kept box, `AGENT_BOX_ID`, labelled `cloudmaster-agent`, with no network.
  - The tutor's "Try it in the sandbox" asks Gemini to pick a lab and fill its input.
  - The server re-checks that input, then runs the lab in this box: one run at a time, in its own folder, deleted afterwards. If the box is busy or unavailable, a throwaway box is used.
  - The box pauses itself when idle and is billed on active CPU only.
  - It is managed with `npm run box:agent` (`-- --status`, `-- --delete --yes`).
- Learner input only ever reaches a box as a file. The commands are fixed by the server.
- **Box lock:** `lock:agentbox` in Redis (`SET NX PX`, released with compare-and-delete) keeps one run at a time across instances; if it is busy the run uses a throwaway box.

## Professor Cloud Missions and Live Box

The loop: tutor picks a mission → learner submits → grader → sandbox → checks → explanation → study event.

1. **Pick.** `pickMission` (`src/services/missions.ts`) chooses one of 3 fixed missions (`src/data/missions.ts`) from the weakest pillar. No randomness; the model never chooses.
2. **Submit.** `POST /api/labs/missions/:id/submit` validates the input (15 commands × 800 chars, 10 KB documents) and stores an attempt (`mission_attempts`).
3. **Grade.** With QStash, a signed job (`/api/jobs/grade-mission`) grades it. Without, the page calls `POST /api/labs/missions/attempts/:id/run`, which grades inside that request. `runMissionAttempt` claims the attempt atomically (queued, or a claim older than 3 minutes), so it never runs twice at once.
4. **Decide.** `gradeMission` is code. A model only explains failed checks, from fixed data (never the learner's text): Gemini, then Inception, then xAI.
5. **Pay.** XP is paid once, on the first clear (`mission_progress.first_cleared_at`, claimed in a transaction).
6. **Live Box.** `src/services/missionEvents.ts` keeps up to 200 events per attempt for 10 minutes (Redis list `mission:ev:<id>`, or memory). `GET /api/labs/missions/attempts/:id/events?after=n` long-polls up to 20 s, owner-only. `src/components/LiveBox.tsx` shows the stages, commands, output and each check as it is decided. Box output is cleaned (no ANSI or control characters, 160 chars per line) and shown as text only.

- **Box model gateway** (`/api/box-llm`): built, off. Needs `BOX_LLM_GATEWAY_SECRET` and something that issues per-attempt tokens (not built).
- **API tests:** `postman/` (Newman, `npm run api:test`, Contract folder needs no sandbox).

## Where learning data flows

- **Quiz answers** feed readiness evidence (`quizHistory`); a miss mints a review card.
- **Study events** feed the shared agent memory that the tutor reads (`dispatchStudyEvent`). Lab results from the sandbox are study events too.
- **One readiness number** everywhere (`readinessReport.readinessScore`). The forecast stays hidden until 15 evidence points.
