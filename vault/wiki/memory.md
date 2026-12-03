# Memory

Durable facts and decisions. Dated where it matters. See [[architecture]] and [[prs]].

## The owner and the goal

- Solo builder. Wants an app that is cheap to run, really works, is security-focused and is good enough to be top-rated in the stores.
- Targets: Google Play first, then the Microsoft Store. The Apple App Store comes later (the iOS shell is unbuilt).
- Prefers "not tested" over a guess, and short summaries that read well out loud.

## Decisions (owner)

- **Merging:** the agent never merges, deploys, deploys rules or runs production migrations without an explicit yes. On 2026-12-02 the owner gave one-time permission that merged #4 to #8.
- **Stacked PRs:** small draft PRs, at most 5 deep, merged bottom-up.
- **Custom flashcards:** a signed-in learner's cards sync to their account and are wiped on sign-out. Guest cards stay on the device.
- **Starting XP is 0** (no seeded progress).
- **CSP** rolls out report-only first. A real Google sign-in must pass before enforcing it.
- **System Status** uses only cheap or cached probes. The public view shows ok/degraded/down only.
- **Fact checks** are reports only. Every item needs human review, and nothing is called verified.
- **Drizzle migration 0001:** approved. There is no production database yet.
- **Agent box (2026-12-02):** Professor Cloud runs the existing labs in one kept Upstash Box. Do not delete it in tests.
- **Obsidian (2026-12-02):** installed (1.15.1). This vault is the Markdown memory layer.

## Rules learned the hard way

- First-run cards (the first question) are decided from account progress, never from a browser-only flag alone.
- Study minutes are keyed by the learner's local date. Charts never fill in sample numbers.
- Never key a rate limit or a trust decision on a client-supplied header.
- A model may fill a lab's inputs but never choose a command.
- Exiting Node with `process.exit()` while Box sockets are open can crash on Windows. Set `process.exitCode` instead.
