# NEXT: what to work on, in order

Updated 2026-12-02. The newest session note in `sessions/` has the details. Rules: `AGENTS.md`. Decisions: [[decisions]].

## Waiting on the owner (do not start without a yes)

1. **Review and merge** #16, then the Missions PR (see [[prs]]). Both are HIGH RISK. Close #17 after.
2. **Read the privacy text** for Missions and Live Box (`src/services/legalPages.ts`). `PrivacyInfo.xcprivacy` was not changed (no new data types); confirm.
3. **Rotate** the SSH key that was pasted in chat (dev box `aws_testing`), and the older exposed keys.
4. **Pick the next idea** from [[ideas]]. Recommended: #2 Break-and-Fix Incidents or #3 Miss → Prove (they reuse missions and Live Box).
5. **Deploy steps** (roadmap step 4: Cloud Run + Cloud SQL) remain open. At deploy: set `QSTASH_TOKEN`, `MISSION_JOB_BASE_URL` and the signing keys, run migration 0002, and create the box-hygiene schedule (a cloud action; needs a yes).

## Ready for an agent (no owner decision needed)

1. Keep the vault true: after any change, update this page, [[prs]] and a session note.
2. Real-device check of Live Box on a phone (needs the owner's device).
3. Tests not yet written: a browser test of resuming a pending attempt after leaving the page; a Redis-backed test of the Live Box event list and the box lock against real Redis (needs the owner's OK to use Redis).

## Not tested yet (say so in reports)

- Real QStash delivery (signed jobs were tested with a local stand-in).
- The box model gateway (off; no token issuer).
- Inception and xAI explanations (only their model lists were checked).
- The Redis lock and Live Box events against real Redis with several server instances.
- Postman desktop app import, and the "Live" folder through Newman.
- Real devices, real Google sign-in, live Firebase.
