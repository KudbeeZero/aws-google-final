# 2026-12-03: box platform audit

Branches `sec/sandbox-hardening` (#34) and `docs/merge-record-28-32` (#33). See [[NEXT]], [[decisions]], [[prs]].

## Asked

- A pasted brief: make Upstash Box a major advantage (simulated cloud worlds, break-and-repair, evidence, Cloud Arena), update all relevant Markdown, audit first.

## Built

- Read-only audit and an approved plan.
- #34: sandbox command path rules (server and in-box), agent lock lifetime and unreachable-Redis handling, late-box cleanup.
- #33: `docs/ARCHITECTURE.md`, `docs/BOX_PLATFORM.md`, ROADMAP Phase I, governance rules in AGENTS.md, stale statements fixed.

## Verified

- #34: npm run check (208 tests, 1 skipped locally for lack of Python), rules tests (68), CI green including the in-box guard test.

## Not tested

- No real box run for #34. Browser tests not rerun. Provider prices and moto limits were read from public pages, not measured.

## Decided by the owner

- In [[decisions]].

## Open

- Merges; a live run for #34; privacy wording about the kept agent box; evidence retention before phase 5.

## Git at the time of writing

#33 and #34 are drafts based on `main` 94e10e0.
