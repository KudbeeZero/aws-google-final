# Memory

Durable facts and rules. Dated where it matters. Owner decisions are in [[decisions]]; see also [[architecture]] and [[prs]].

## The owner and the goal

- Solo builder. Wants an app that is cheap to run, really works, is security-focused, and is good enough to be a top app in the stores, built on things no other study app does (hands-on sandbox missions, Live Box).
- Targets: Google Play first, then the Microsoft Store. The Apple App Store comes later (the iOS shell is unbuilt).
- Prefers "not tested" over a guess, and short summaries that read well out loud.

## Rules learned the hard way

- First-run cards (the first question) are decided from account progress, never from a browser-only flag alone.
- Study minutes are keyed by the learner's local date. Charts never fill in sample numbers.
- Never key a rate limit or a trust decision on a client-supplied header.
- A model may fill a lab's inputs but never choose a command, and never decides pass or fail.
- Exiting Node with `process.exit()` while Box sockets are open can crash on Windows. Set `process.exitCode` instead.
- **PowerShell `$env:X = ''` deletes the variable**, so dotenv reloads the real value from `.env`. Start test servers with Redis or AI turned off from Bash (`VAR= node ...`) and confirm with `/api/health`. (2026-12-02: two "Redis off" servers used the real Redis counters.)
- **A stale test server can hold the port.** A new server then fails with EADDRINUSE while the old code keeps answering. Check the port's process before trusting a test run.
- **Express `req.on("close")` fires as soon as the body is read**, not when the client leaves. Use `res.on("close")` to detect a client that left.
- The production server bundle is CommonJS: ESM-only packages (`@upstash/box`) need a dynamic `import()`.
- The project compiles without strictNullChecks, so union narrowing on an `ok` flag does not work; use flat result types.
- The app allows 120 API requests a minute per IP. Back-to-back browser test runs can hit 429; wait a minute between runs.
- `scp` to an Upstash Box fails (no SFTP subsystem). Send files as base64 over ssh, or use the Box SDK's `files.write`.
- In the `cm-missions` worktree, `node_modules` is a junction to `cm-status/node_modules`. Run tools as `node node_modules/<pkg>/...` (there is no `npx tsc`, and `newman` is not installed there).
- Live Box events can contain the learner's own commands (shown only to them, kept up to 10 minutes). The privacy policy says so; keep it true if this changes.
