# 2026-12-02: labs incidents

Branch `feat/incident-labs`. See [[NEXT]], [[decisions]].

## Asked

- Sandbox not working ("The mission could not start (404)").
- "sandbox labs needs an upgrade and top feature in the app"; chose: own tab plus Today card, Break-and-Fix first.
- Agent Workforce "needs an upgrade intelligent and visual make it the best app feature"; "work this into qstash and upstash boxes and come up with a master feature"; "Service Glossary needs an upgrade too".
- "run live test in upstash box's and verify this works live".

## Built

- 404 cause: the owner's dev server had been running since before Missions existed; a current server has the routes.
- #21: Labs tab, Cloud Labs header, Today card, three break-and-fix incidents, par bonus.
- [[master-feature]] proposal.

## Verified

- `npm run check` (110 tests), Postman Contract 27/27, `tests/smoke/labs.mjs` 22/22 (simulated sandbox).
- Live in the agent box: `tests/smoke/incidents-live.mjs` 4/4 through the local QStash dev server, plus one run through the screen (+140 XP). Box clean afterwards.

## Not tested

- QStash delivery to a deployed URL. Real phones for the new tab. Moto runs on the dev box (the install was blocked by the permission check; not worked around).

## Decided by the owner

- See [[decisions]].

## Open

- Agent Workforce upgrade, Service Glossary upgrade, master feature phases 2 to 5. Merges of #19, #20, #21.

## Git at the time of writing

Commits (last 18 hours):
```
f80f2cd feat(labs): Cloud Labs tab, Today card and three break-and-fix incidents
a513b76 docs: record CSP preview results and the public site's unauthorized sign-in domain
c20e6e3 feat(security)!: enforce the Content Security Policy; allow the font host the service worker fetches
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
```
Uncommitted:
```
(clean)
```

## Follow-up: "the sandbox stops"

- The owner signed in with Google and ran only the starter look-around commands. Re-ran that input and input plus fix in the agent box (2 runs): look-only fails 2 of 3 checks, with the fix all 3 pass. The sandbox works; the screen was unclear.
- Fixed on #21: silent commands print `(no output)`, checks say PASS or FAIL in words, the result scrolls into view, a look-only run says nothing changed, and incident starters say to add the fix.
- Verified: `npm run check` (113 tests), `tests/smoke/labs.mjs` 24/24.
