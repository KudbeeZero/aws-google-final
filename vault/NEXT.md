# NEXT: what to work on, in order

Updated 2026-12-03 (after #34, the sandbox boundary, merged). One draft waits: #35 (privacy wording). Platform plan: `docs/BOX_PLATFORM.md`. The newest session note in `sessions/` has the details. Rules: `AGENTS.md`. Decisions: [[decisions]]. Live tests: `docs/live-tests.md`.

**Heads-up: merging to `main` publishes the web front end** to the public Cloudflare Pages site (no backend there). Treat a merge as a front-end release.

## Waiting on the owner (do not start without a yes)

0. **Box platform:** read and decide #35 (privacy wording). The kept agent box has not run the new boundary: one mission run there needs a yes. 14 empty tables from a test migration stay in the local PostgreSQL `postgres` database (owner: keep for now).

1. **Sign in once on a server with the enforced policy** (`docs/live-tests.md`). #20 merged without a recorded real-account sign-in; the browser test reaches Google's account chooser only. Rollback: `CSP_MODE=report` on a server; on Pages, revert `public/_headers`.
2. **Google sign-in fails on the public site** (`aws-google-final.pages.dev`: `auth/unauthorized-domain`, checked 2026-12-02). If it should work there, add that domain in Firebase Console, Authentication, Settings, Authorized domains.
3. **Template Doctor AI help** ([[cloud-labs]]): merged, off by default. One more live fix to confirm the "no deletion rules" prompt (needs a yes), then decide whether to switch it on (`DOCTOR_AI=on`).
4. **Read the privacy text** for Missions, Live Box and Template Doctor AI (`src/services/legalPages.ts`).
5. **Rotate** the older exposed keys. (The pasted dev-box SSH key is deferred to production by the owner's decision; it is in the deploy step.)
6. **Approve the next master-feature phase** (regression pages) in [[master-feature]], or change it.
7. **Deploy** (roadmap step 4: Cloud Run + Cloud SQL).
   - Before going to production: rotate the pasted dev-box SSH key.
   - At deploy: set `QSTASH_TOKEN`, `MISSION_JOB_BASE_URL` and the signing keys, and run migration 0002.
   - Then create the box-hygiene schedule (a cloud action; needs a yes) and rerun `tests/smoke/queue-live.mjs` against real QStash.

## Asked for by the owner, not built yet (in this order)

1. **Lab teaching layer** ([[cloud-labs]]): help, run replay, guest tour and miss to proof are merged; covering more labs needs new or newly matched questions. Next ideas, each needs a yes: mistakes come back, attack replay, proof card.
2. **Box platform phase 2** (approved plan, next): queue recovery and stronger template grading; include raising the QStash delivery timeout (90 s) above the longest grading run (about 110 s).
3. Master feature phases 3 to 5.

## Ready for an agent (no owner decision needed)

0. Add a live check of late-box deletion and the reaper in a disposable box (needs a yes).
1. Keep the vault true: after any change, update this page, [[prs]] and a session note.
2. A browser test of resuming a pending mission attempt after leaving the page (no box needed: use a non-JSON IAM answer).
3. Make account-deletion cleanup failures visible (they are silent today).
4. Roll the daily path and Reward Chest cooldowns over at the learner's local midnight instead of UTC (`lib/studyDays.ts` pattern).

## Not tested yet (say so in reports)

- QStash delivery to a deployed URL (the queue was tested with the official local QStash dev server; the real token works).
- The box model gateway (off; no token issuer).
- The native iOS app, live Firebase rules. (The owner reports that mobile and Google sign-in work; no device or browser details recorded, and CSP console reports were not checked.)

Tested live on 2026-12-02 (see `docs/live-tests.md`): the Redis lock and event list across 6 processes, Inception and xAI explanations, the QStash queue with flow control, and the Postman Live folder.
