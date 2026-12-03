# Ten ideas no other study app has

Written 2026-12-02 at the owner's request ("we build and ship things that no one else is doing"). All of them follow the house rules: rewards are skill-based and shown up front, nothing is random, code decides pass or fail, and models only explain. Status lives in `ROADMAP.md`; see [[NEXT]].

| # | Idea | What the learner gets | Status |
| :-- | :-- | :-- | :-- |
| 1 | **Live Box** | Watch your own commands run in a real sandbox; each check lights up as it is decided | **Built** (A57) |
| 2 | **Break-and-Fix Incidents** | The box starts broken (public bucket, wildcard policy, unencrypted stack); fix it in the fewest steps | Idea |
| 3 | **Miss → Prove** | A wrong exam answer unlocks a 60-second mission that proves the concept by hand | Idea |
| 4 | **Blast Radius Replay** | Run your IAM policy against a fixed set of attacker actions and see what would have gotten through | Idea |
| 5 | **Bill Shock Simulator** | Your CloudFormation template is priced against a fixed, dated price table (cost pillar) | Idea |
| 6 | **Architecture Builder that deploys** (G4) | A drag-and-drop diagram becomes a template that runs in moto and is graded | Idea |
| 7 | **Professor Replay** | The tutor walks back through your own run check by check, using only check data | Idea |
| 8 | **Seven-Day Campaign** | A fixed storyline (a startup's AWS account) where each day's mission builds on the last | Idea |
| 9 | **Proof-of-Skill card** | A server-signed card of the checks you passed that anyone can verify, with no personal data | Idea |
| 10 | **Ghost Run** | Race your own earlier best attempt (steps and time) on the same mission | Idea |

## Notes for whoever builds the next one

- Ideas 2, 3 and 7 reuse what exists: missions, `gradeMission`, the Live Box event list and `dispatchStudyEvent`. They are the cheapest next steps.
- Idea 4 can run fully in code (an IAM policy simulator over a fixed action list) with no box.
- Idea 5 needs a dated price table checked by a human; never present it as live AWS pricing.
- Idea 9 must not reveal the learner's identity; sign only mission id, check ids, date and a random card id.
- Idea 10 must compare only against the learner's own attempts (no invented opponents or social proof).
