# CloudMaster vault

Project memory for CloudMaster, the AWS Certified Cloud Practitioner (CLF-C02) study app. Open this folder in Obsidian as a vault.

**Starting a session? Read [[NEXT]] first, then the newest note in `sessions/`.**

- [[NEXT]]: what to work on next, in order
- [[memory]]: durable facts and rules learned the hard way
- [[decisions]]: the owner's decisions, with dates
- [[cloud-labs]]: the Cloud Labs flagship plan and ten ideas
- [[box-capabilities]]: what can be changed on Upstash Box
- [[architecture]]: points to `docs/ARCHITECTURE.md` (current) and `docs/BOX_PLATFORM.md` (planned)
- [[prs]]: the PR stack and what each PR does
- [[ideas]]: the ten product ideas, and which are built
- `sessions/`: one note per working session (what was done, verified, decided, left open)

The repo files stay authoritative:
- `ROADMAP.md` for status;
- `AGENTS.md` for rules;
- `docs/HANDOFF.md` for the current state.

When they disagree with this vault, fix the vault.

## Session routine (every agent, every session)

1. **Start:** `npm run session:brief` (a Claude Code SessionStart hook runs it for you). It prints [[NEXT]], the newest session note, the branch and recent commits.
2. **Before stopping:** `npm run session:note -- <slug>` creates today's note pre-filled from git. Fill in what you did, what you verified, what you did not test, and what the owner decided. Then update [[NEXT]], [[prs]] and, if anything was decided, [[decisions]].
3. **Never** write secrets, keys, box ids, emails or other personal details in the vault. The repo is public.
