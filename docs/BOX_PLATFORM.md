# CloudMaster Box platform: design and roadmap

The owner's direction (2026-12-03): grow the sandbox from a lab runner into a simulated cloud training environment. **Learn → build → break → debug → secure → verify → master.** Upstash runs the code; CloudMaster owns the missions, grading, learning record and teaching.

This page is a **plan**. Only items marked built exist. What runs today is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Status words

| Word | Means |
| :--- | :--- |
| CODE COMPLETE | Committed implementation |
| TEST VERIFIED | Passing test output seen |
| LIVE VERIFIED | Evidence from the real external service |
| PRODUCTION READY | Implementation, tests, security and operations gates all passed |

Nothing here is PRODUCTION READY: the backend is not deployed.

## Layers

| Layer | Job | State |
| :--- | :--- | :--- |
| Learning platform | React, Capacitor, Professor Cloud | Built |
| Job delivery | QStash | Built; real delivery untested |
| Locks and live state | Redis (never permanent storage) | Built |
| Box orchestrator | Provision, snapshot, execute, inspect, grade, recover, behind one provider interface so mission logic is not tied to one sandbox vendor | Partly built (`boxLab.ts`, `boxIsolation.ts`); interface proposed |
| Lab boxes and agent box | Disposable runs; one kept grading box that is never a learner shell | Built |
| Scenario and security labs | Break-and-fix packs | Small set built |
| Verified learning evidence | PostgreSQL: mission history, mastery, readiness | Attempts and first clears built; evidence proposed |

## Mission specification (proposed)

Every mission carries: id and version, exam objective, difficulty, scenario, instructions, starting environment, allowed operations, grading specification, evidence requirements, expected outcomes, cleanup and teaching explanation. Grading stays deterministic; Professor Cloud explains and cannot change a verdict.

Today's missions have no version or difficulty, and the IAM and build-template checks are written for one mission each. The first step is to make grading data-driven and versioned without changing results.

## Evidence and replay (proposed, needs an owner decision)

To keep: mission and snapshot versions, submitted files, commands, logs, checker versions, per-check outcomes, verdict, duration and cleanup result. Today the answer is erased after grading and the replay lasts 10 minutes. Keeping submissions changes the privacy promise, retention and account deletion, so it waits for the owner's yes.

## What the simulator can and cannot do

Source: [moto documentation](https://docs.getmoto.org/en/latest/docs/iam.html), read 2026-12-03. Only S3, CloudFormation practice deploy and IAM/template linting are used by CloudMaster today.

| Area | Limit that shapes missions |
| :--- | :--- |
| IAM | Permissions are not enforced by default; the optional enforcement is described as "very basic". Grade policies by analysis, not by trying access |
| Lambda | Real execution needs Docker; without it, invocations return canned replies |
| EC2, VPC, security groups | API state only: no machines and no network traffic |
| CloudFormation | Create and update work; rollback and drift detection are not implemented |
| RDS, DynamoDB, CloudWatch, SQS, SNS, Route 53, load balancing, Auto Scaling | Service pages exist; depth of coverage not yet checked |

So "the application is down" must be decided by CloudMaster rules over resource state. Never present it as real traffic or a complete AWS.

## Provider facts and cost

Read 2026-12-03; check again before relying on them.

- [Box pricing](https://upstash.com/pricing/box): small box 2 vCPU, 4 GB, $0.10 per active CPU hour; storage $0.10 per GB per month, snapshots included; free tier 10 concurrent boxes and 5 CPU hours a month. The wording of "CPU hour" (per box or per core) is ambiguous, so cost per run must be measured. A 60 s run on a small box should be under one US cent; not measured.
- [Snapshots](https://upstash.com/docs/box/overall/snapshots.md) keep files and runtime, not network policy or size.
- [Ephemeral boxes](https://upstash.com/docs/box/overall/ephemeral-box.md) delete themselves (at most 3 days). Worth testing as a second safety net behind the reaper.
- [Network policy](https://upstash.com/docs/box/overall/network-policy.md): the default is full outbound access, so every restore must set `deny-all`.
- [QStash pricing](https://upstash.com/pricing/qstash): free plan 1,000 messages a day, each retry billed; dead-letter retention 3 days free.
- [Deduplication](https://upstash.com/docs/qstash/features/deduplication.md) lasts 10 minutes. [Failure callbacks](https://upstash.com/docs/qstash/features/callbacks.md) fire after the last retry.

## Secrets

Measured on 2026-12-03 in a separate short-lived box with a network allow list of one host.

| Way | What happens |
| :-- | :--- |
| `attachHeaders` (per box, set at creation) | A proxy adds the header to requests to that host. The value was not found in processes, environments or searched files, even as root, and the box listing did not return it. **Any process in the box can still use it**, including an unprivileged one with an emptied environment |
| `env` (per box) | Readable inside the box. Not a secrets store |
| Account-level box env | Copied into every new box, so learner boxes would get it. Currently empty; keep it empty |

Rules: never attach a secret to a box that runs learner work or to the kept agent box. A future AI feature inside Box needs its own box, a one-host allow list, a short lifetime and a provider key that can be revoked on its own. Mercury (`mercury-3`) answered a request from such a box. Nothing in the app does this today.

**Cost rules:** keep 60 s per run, 3 concurrent disposable runs per server, 15 runs per user per day and the one kept agent box until measurements justify a change. No new provider resources without the owner's yes.

## Roadmap

| Phase | Work | State |
| :-- | :--- | :--- |
| 0 | Sandbox hardening: restricted run identity, one command validator, verified cleanup, lock lifetime, late-box cleanup | **Merged (PR #34).** LIVE VERIFIED in disposable boxes with real Redis: boundary, labs, sweep, lock. Late-box deletion is TEST VERIFIED only. The kept agent box was not exercised |
| 1 | Documentation: this page and [ARCHITECTURE.md](ARCHITECTURE.md) | In review |
| 2 | Queue recovery (publish fallback, stuck attempts, failure callback) and stronger template grading | Next |
| 3 | Versioned mission spec, sandbox provider interface, practical skill scored apart from recall | Proposed |
| 4 | Break-and-repair packs: IAM first, then security groups and RDS, as simulated state | Proposed |
| 5 | Durable evidence and replay | Needs the retention decision |
| 6 | Simulation world map, then Cloud Arena | Proposed |
| 7 | More certifications | Proposed |

## Cloud Arena (idea)

A learner enters a broken simulated environment (an app marked down, an exposed bucket, an over-powered role, an unprotected database, a failing deploy) and is scored on correctness, security, efficiency and understanding, with Professor Cloud as instructor. Timed challenges, leaderboards and teams come later. Prerequisites: server-owned scores (today XP lives in the browser and the leaderboard trusts the client), versioned missions, durable evidence, and a queue that can run more than one grade at a time.
