# Master feature: On Call

A design proposal (2026-12-02), made after the owner asked to tie the labs, QStash, Upstash Box and the agent workforce into one top feature. Only phase 1 is built. Each later phase needs the owner's go-ahead. See [[ideas]], [[NEXT]], [[decisions]].

## The idea in one line

You are on call for a small company's AWS account. Real incidents happen in a real sandbox, your agent team shows where you are weak, and what you fixed can break again until you truly know it.

## How the pieces fit

| Piece | Job |
| :--- | :--- |
| Upstash Box | Holds the broken account. Fixed server commands break it; fixed checks grade the repair. |
| QStash | Delivers grading jobs one at a time. Later: "pages" the learner with delayed and scheduled incidents. |
| Agent workforce | A visual board of the six pillars, one agent per pillar, coloured only by the learner's own evidence. |
| Tutor models | Explain failed checks from check data. They never pick, grade or award anything. |

## Phases

| # | Phase | What the learner gets | Needs | Status |
| :-- | :-- | :-- | :-- | :-- |
| 1 | **Incidents** | Labs tab, Today card, three broken accounts to repair, bonus for a tight fix | Box, QStash or inline | **Built**, tested live in the agent box |
| 2 | **War Room** | The Agent Workforce screen becomes a live system map: six pillars, each with its agent, open incidents and weak topics. Tapping a pillar starts the matching incident or drill | No new cloud action | **Built** (A64), draft PR |
| 3 | **Regression pages** | Days after you resolve an incident, it can "regress" and reappear for a quick re-fix (spaced repetition on real tasks). In-app only | QStash delayed messages; real delivery needs a deployed URL | Planned |
| 4 | **Daily on-call** | One incident a day picked from the weakest pillar, with an on-call streak | A QStash schedule (a cloud action) | Planned |
| 5 | **Postmortem** | Professor Cloud walks through your run check by check; race your own best fix | Check data only | Planned |

## Rules that hold in every phase

- Rewards are fixed and shown before starting. Nothing is random.
- Code decides pass or fail. No model sees learner commands.
- No keys in a box; no network from the grading box.
- The board never shows invented health, learners or activity: no evidence means "not assessed".
- A regression or page can never take XP away.

## Template Doctor and AI features

See [[cloud-labs]].

## Also queued

- **Service Glossary upgrade:** each service links to the incident or lab that proves it, shows its pillar and exam domain, and can start a three-question drill.
