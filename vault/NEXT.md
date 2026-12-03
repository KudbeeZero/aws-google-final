# NEXT: what to work on, in order

Updated 2026-12-02 (after #16 and #18 merged). The newest session note in `sessions/` has the details. Rules: `AGENTS.md`. Decisions: [[decisions]]. Live tests: `docs/live-tests.md`.

**Heads-up: merging to `main` publishes the web front end** to the public Cloudflare Pages site (no backend there). Treat a merge as a front-end release.

## Waiting on the owner (do not start without a yes)

1. **Review and merge** draft PR #19 (`test/live-integrations`, see [[prs]]). Low risk.
2. **CSP enforcement, draft PR #20** (HIGH RISK, stacked on #19): do the 2-minute sign-in check in `docs/live-tests.md`, then say whether to merge. Merging publishes it to the public front end.
3. **Google sign-in fails on the public site** (`aws-google-final.pages.dev`: `auth/unauthorized-domain`, checked 2026-12-02). If it should work there, add that domain in Firebase Console, Authentication, Settings, Authorized domains.
4. **Read the privacy text** for Missions and Live Box (`src/services/legalPages.ts`).
5. **Rotate** the older exposed keys. (The pasted dev-box SSH key is deferred to production by the owner's decision; it is in the deploy step.)
6. **Review draft PR #21** (`feat/incident-labs`, stacked on #20): Labs tab, Today card, three break-and-fix incidents.
7. **Approve the War Room phase** of [[master-feature]] (or change it).
8. **Deploy** (roadmap step 4: Cloud Run + Cloud SQL).
   - Before going to production: rotate the pasted dev-box SSH key.
   - At deploy: set `QSTASH_TOKEN`, `MISSION_JOB_BASE_URL` and the signing keys, and run migration 0002.
   - Then create the box-hygiene schedule (a cloud action; needs a yes) and rerun `tests/smoke/queue-live.mjs` against real QStash.

## Asked for by the owner, not built yet (in this order)

0. **Template Doctor AI help** ([[cloud-labs]]): built, off by default, HIGH RISK draft PR, run live once. Left: one more live fix to confirm the "no deletion rules" prompt (needs a yes), and the owner's decision to merge and switch it on. Five drafts are stacked: merge before adding another.
1. **Agent Workforce upgrade**, smarter and visual ("make it the best app feature"): phase 2 of [[master-feature]].
2. **Service Glossary upgrade** (see [[master-feature]], "Also queued").
3. Master feature phases 3 to 5.

## Ready for an agent (no owner decision needed)

1. Keep the vault true: after any change, update this page, [[prs]] and a session note.
2. A browser test of resuming a pending mission attempt after leaving the page (no box needed: use a non-JSON IAM answer).
3. Make account-deletion cleanup failures visible (they are silent today).
4. Roll the daily path and Reward Chest cooldowns over at the learner's local midnight instead of UTC (`lib/studyDays.ts` pattern).

## Not tested yet (say so in reports)

- QStash delivery to a deployed URL (the queue was tested with the official local QStash dev server; the real token works).
- The box model gateway (off; no token issuer).
- The native iOS app, live Firebase rules. (The owner reports that mobile and Google sign-in work; no device or browser details recorded, and CSP console reports were not checked.)

Tested live on 2026-12-02 (see `docs/live-tests.md`): the Redis lock and event list across 6 processes, Inception and xAI explanations, the QStash queue with flow control, and the Postman Live folder.
