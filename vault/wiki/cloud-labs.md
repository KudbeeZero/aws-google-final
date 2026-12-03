# Cloud Labs: the flagship plan

Approved by the owner 2026-12-02. **The proprietary rule: AI proposes, the sandbox proves.** A model never grades, awards XP, or shows an unproven fix. See [[master-feature]], [[box-capabilities]], [[NEXT]].

## Ten ideas

| # | Idea | What the learner gets | Model use | Status |
| :-- | :--- | :--- | :--- | :--- |
| 1 | Verified Fix | A patch shown only after the sandbox proves it passes | Per press | **Built**, off by default |
| 2 | Pair Doctor | Three tiers of hints on each check run, never the full answer | Per hint | **Built**, off by default |
| 3 | Deploy Rehearsal | The template deploys into a mock AWS | None | **Built** |
| 4 | Red Team Run | A fixed attacker script probes the mock account | None | Idea |
| 5 | Incident Forge | AI drafts incidents; each must prove itself and the owner approves | Owner batch | Idea |
| 6 | Two Doctors | DeepSeek and Grok each propose a fix; the sandbox scores both | Per press | Idea |
| 7 | War Room | A six-pillar map coloured only by the learner's own evidence | None | **Built** (#25) |
| 8 | My Mistakes Come Back | A failed check returns days later (QStash delay) | None | Idea |
| 9 | Living Architecture Map | A diagram of the sandbox's resources | None | Idea |
| 10 | Proof Replay | Step through your run; share a server-signed card | None | Idea |

## Teaching layer (approved 2026-12-03)

Command Coach, tap-to-build, check lessons, run replay and the guest tour are built and proven live (2026-12-03, three box runs). Miss to proof is merged (#29; 7 hand-checked questions, 5 labs). Later, each with its own yes: mistakes come back, attack replay, proof card.

## Phases

1. **Template Doctor Pro, code-graded** (built): pillar score from fixed rules (`src/lib/templateReview.ts`), what-changed since the last checkup, practice deploy in moto, three template challenges (260 XP).
2. **Verified Fix and Pair Doctor** (merged, #23): the server calls DeepSeek, then xAI; the offline box only proves the patch (`src/lib/patchJudge.ts`: no cfn-lint errors, every decided rule passes, no resource removed or switched off, linter not silenced). Challenge copies are refused (matched by resource names, so renaming gets around it). Off unless `DOCTOR_AI=on`. Run live 2026-12-02: both providers proved a fix of the sick example on the first try (`docs/live-tests.md`). Both added object deletion, so the screen now warns about it. HIGH RISK.
3. Later ideas, each with its own go-ahead.

The wider sandbox platform plan is in [docs/BOX_PLATFORM.md](../../docs/BOX_PLATFORM.md).
