# Architecture

See [[memory]] for decisions and [[prs]] for open work.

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
| QStash / Workflow | Not used yet (planned, Phase F) | - |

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

## Where learning data flows

- **Quiz answers** feed readiness evidence (`quizHistory`); a miss mints a review card.
- **Study events** feed the shared agent memory that the tutor reads (`dispatchStudyEvent`). Lab results from the sandbox are study events too.
- **One readiness number** everywhere (`readinessReport.readinessScore`). The forecast stays hidden until 15 evidence points.
