# Cloud Labs: the flagship plan

Approved by the owner 2026-12-02. **The proprietary rule: AI proposes, the sandbox proves.** A model never grades, awards XP, or shows an unproven fix. See [[master-feature]], [[box-capabilities]], [[NEXT]].

## Ten ideas

| # | Idea | What the learner gets | Model use | Status |
| :-- | :--- | :--- | :--- | :--- |
| 1 | Verified Fix | A patch shown only after the sandbox proves it passes | Per press | Phase 2 |
| 2 | Pair Doctor | Three tiers of hints on each check run, never the full answer | Per hint | Phase 2 |
| 3 | Deploy Rehearsal | The template deploys into a mock AWS | None | **Built** |
| 4 | Red Team Run | A fixed attacker script probes the mock account | None | Idea |
| 5 | Incident Forge | AI drafts incidents; each must prove itself and the owner approves | Owner batch | Idea |
| 6 | Two Doctors | DeepSeek and Grok each propose a fix; the sandbox scores both | Per press | Idea |
| 7 | War Room | A live six-pillar map coloured only by lab results | None | Idea |
| 8 | My Mistakes Come Back | A failed check returns days later (QStash delay) | None | Idea |
| 9 | Living Architecture Map | A diagram of the sandbox's resources | None | Idea |
| 10 | Proof Replay | Step through your run; share a server-signed card | None | Idea |

## Phases

1. **Template Doctor Pro, code-graded** (built): pillar score from fixed rules (`src/lib/templateReview.ts`), what-changed since the last checkup, practice deploy in moto, three template challenges (260 XP).
2. **Verified Fix and Pair Doctor** on the DeepSeek and xAI APIs. The server calls the model; the offline box only proves the patch. `deepseek-flash` first, `grok-4.3` as fallback (ids from the providers' docs, **not yet confirmed against either API**). Off by default, daily dollar cap, no Redis means off, privacy text names both providers. HIGH RISK.
3. Later ideas, each with its own go-ahead.
