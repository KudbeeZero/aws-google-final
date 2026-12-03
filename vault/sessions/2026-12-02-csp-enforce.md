# 2026-12-02: csp enforce

Branch `sec/csp-enforce`. See [[NEXT]], [[decisions]].

## Asked

- "Next logical step": the owner reports the app was tested on mobile and Google sign-in works, and will not rotate the SSH key until production.

## Built

- Recorded both on `test/live-integrations` (#19).
- Found that merging to `main` publishes the front end to the public Cloudflare Pages site; the earlier "nothing deployed" report was wrong about the front end.
- `sec/csp-enforce` (#20): CSP enforced in production and in `public/_headers`; `fonts.gstatic.com` added to `connect-src`; `tests/smoke/csp.mjs`.

## Verified

- Before the fix, enforcement on the production build: 10/12; web fonts failed on the second visit (service worker fetch blocked).
- After: `npm run check` exit 0; `tests/smoke/csp.mjs` 12/12 with `CSP_MODE` unset in production; no `[csp]` lines in the server log; phone screenshot read.
- Dev server with `CSP_MODE=enforce`: app loads, Google pop-up reaches the account chooser, 0 violations.

- PR #20 checks (checks, image, Cloudflare Pages) passed. `tests/smoke/csp.mjs` against the #20 Pages preview: 11/12; the one failure is the Google pop-up, which closes with `auth/unauthorized-domain`.
- The public site `aws-google-final.pages.dev` (current `main`) fails Google sign-in the same way, so it is not caused by the policy.

## Not tested

- Completing a real Google sign-in with enforcement on, signed-in screens, audio and wallet flows under the policy.
- The device and address of the owner's mobile test were not recorded.

## Decided by the owner

- Mobile and Google sign-in work. The pasted SSH key is rotated at production, not before.

## Lessons

- Content Security Policy blocks inside a service worker never reach the page; read the server's `[csp]` report lines.

## Open

- Owner: merge #19; do the sign-in check and decide on #20. See [[NEXT]].

## Git at the time of writing

Commits (last 18 hours):
```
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
97f3711 Merge pull request #9 from KudbeeZero/docs/store-research
b7a3cff Merge pull request #15 from KudbeeZero/fix/first-win-once
da60372 Merge pull request #14 from KudbeeZero/fix/study-days
c3f6165 Merge pull request #13 from KudbeeZero/test/full-suite
1e95063 Merge pull request #12 from KudbeeZero/feat/system-status
ae2cfe0 feat(tutor): Professor Cloud runs sandbox labs in a long-lived agent box
4ae6c29 fix(onboarding): show the first question only to brand-new learners
```
Uncommitted:
```
M .env.example
 M public/_headers
 M src/middleware/csp.ts
 M tests/unit/csp.test.ts
?? agent_memory/
?? tests/smoke/csp.mjs
```
