# Decisions

The owner's decisions, newest first. An agent never makes these on the owner's behalf. See [[memory]] and [[NEXT]].

## 2026-12-02

- **Cloud Labs flagship:** Template Doctor Pro is built first; plan approved ([[cloud-labs]]).
- **DeepSeek and xAI instead of Claude Code** for the AI lab features. The server calls them; the sandbox proves the result.
- **Learner sandboxes get no open internet.** (Chosen: allowlist only; the approved design needs none.)
- **Labs become a top feature:** own main tab plus a Today card; first upgrade is Break-and-Fix incidents (chosen from options).
- **Live test the new labs in Upstash boxes** ("verify this works live"): done with 5 agent-box runs (4 through the local QStash dev server, 1 through the screen).
- **Asked for next:** Agent Workforce upgrade, a master feature on QStash and Upstash Box, and a Service Glossary upgrade.
- **Mobile and Google sign-in work** (owner tested; reported in chat). This unblocks preparing CSP enforcement.
- **The pasted dev-box SSH key will not be rotated until production.** The owner accepts that until then anyone who has that key can reach the dev box. Do not raise it again before the production step.
- **Merge #16 and #18, then move forward** ("you can merge the pr's and move forward"). Done bottom-up after a scratch integration with main passed (check, 68 rules tests, production bundle start); #17 closed as superseded.
- **Work through the "not tested" list.** Taken as the OK for a few agent-box runs (2 queue, 1 Postman Live) and 2 small paid explainer calls; done (see `docs/live-tests.md`). Real phones and real Google sign-in need the owner.
- **The repo may stay public.** The earlier rule "do not push the Missions work until the repo is private" is lifted. Pushing branches and opening **draft** PRs is allowed; merging and deploying still need an explicit yes.
- **One live run approved** in the learner agent box: 4 mission submits (1 wrong, 3 correct). Done; see `sessions/2026-12-02-mission-loop.md`. Any further live run needs a new yes.
- **Live Box** ("make the box come alive in the app") approved and built.
- **Obsidian is the memory layer.** Every session is recorded in `vault/sessions/`, and a new agent must be able to start fully up to date from [[NEXT]] and the newest session note.
- **Ten ideas** were written down ([[ideas]]); only Live Box is built. Each further idea needs its own go-ahead.
- **Inception and xAI** run through a server gateway only. Keys never enter a box. The grading box stays deny-all and never calls a model.
- **Postman** for API tests (collection in `postman/`, run with Newman).
- **Dev box:** `aws_testing` is the development box (Claude Code installed, network allowed). Code reaches it as a git bundle, never through GitHub; push is disabled in its clone; no `.env` or keys are copied there. SSH to it works with a key the owner provided (rotation recommended because it was pasted in chat).
- **Missions design** (plan "Professor Mission Loop") approved: fixed missions, code grading, XP shown up front and paid once, QStash flow control or a Redis lock.
- **Merge permission (one time):** #9 to #15 were merged with the owner's permission. #16 and #17 were held.
- **Agent box:** Professor Cloud runs labs in one kept Upstash Box. Never delete it in tests; never use it for development.

## Earlier

- **Merging:** the agent never merges, deploys, deploys rules or runs production migrations without an explicit yes. Stacked PRs: small drafts, at most 5 deep, merged bottom-up.
- **Custom flashcards:** a signed-in learner's cards sync to their account and are wiped on sign-out. Guest cards stay on the device.
- **Starting XP is 0** (no seeded progress).
- **CSP** rolls out report-only first. A real Google sign-in must pass before enforcing it.
- **System Status** uses only cheap or cached probes. The public view shows ok/degraded/down only.
- **Fact checks** are reports only. Every item needs human review.
- **Drizzle migration 0001:** approved. There is no production database yet.
- **Obsidian** installed (1.15.1).
- **2026-12-02, Template Doctor:** the owner reported phase 1 working and asked for the next build steps. Phase 2 was built with simulated model calls; live calls still need a yes.
- **2026-12-02, Template Doctor:** the owner approved one live test (DeepSeek and xAI, AI spend capped at $0.25, throwaway boxes), then agreed that AI fixes should avoid deleting data and warn when they do.
- **2026-12-03, lab help:** the owner asked for more interactive labs with help, tutorials and examples, and approved the plan "see what every command does": help first, then a run replay and a guest tour. One live box run for the replay still needs a yes.
- **2026-12-03, War Room:** the owner chose to replace the old Swarm Council screen (deleting the panels with made-up results; keeping ask-an-agent notes and reward chests), and agents that decide with fixed code plus an optional AI explanation. Plan approved.
- **2026-12-03, merge:** the owner said "yes merge" for #19 to #23, including both HIGH RISK ones, before a real-account sign-in under the enforced CSP was recorded.
- **2026-12-03, live proof and merge:** the owner said "yes live testing i need you to prove this works you can merge what is needed" for the lab work and the open stack (#24 to #27, including HIGH RISK #25). Done after the live runs passed.
- **2026-12-03, miss to proof:** offered as an alternative to the backend deploy; the owner answered "miss to proof". #28 is not yet approved for merge.
- **2026-12-03, phone layout:** the owner asked to "use the phone layout in the entire app" and to fix the Practice menu, then Professor Cloud's answer layout and menus, then the Service Glossary. Planned as three stacked drafts in that order; no merge approved.
- **2026-12-03, exam simulator:** while the Professor Cloud work was running, the owner reported that dark mode did not work on the "Deep Analysis Vault Locked" panel. Fixed in the Professor Cloud draft.
- **2026-12-03, merge #28 to #32:** the owner said "I want you to merge and get the main current so we can move to the next phase". All five merged, then the records were brought up to date.
- **2026-12-03, Box platform:** the owner asked to make Upstash Box a major advantage (simulated cloud worlds, break-and-repair, evidence, a Cloud Arena) and to update all relevant Markdown. Standing authority for documentation; limits stay (60 s, 3 per server, 15 a day, kept agent box); no deploy, new spend or merge without a yes. The audit plan was approved.
- **2026-12-03, sandbox fix and merge:** the owner asked for the sandbox escape to be fixed and proven, including a run in a disposable box with real Redis, a Mercury (Inception) test inside a box and a look at Box secrets. When asked, the owner chose to merge #34 and #33 (not #35) and to keep the stray local database tables for now.
