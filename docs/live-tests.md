# Live tests

Tests that use real services: Upstash Redis, QStash, the agent box, and the paid explainer models. They are **not** part of `npm run check`. Any test that uses the agent box or a paid API needs the owner's OK first. Never print a key; report only pass/fail.

## How to run them

| Test | Command | Uses | Cost |
| :--- | :--- | :--- | :--- |
| Box lock and Live Box events across several instances | `npm run redis:live-test` | Real Upstash Redis, 6 Node processes | ~150 Redis commands. Uses only `test:redislive:*` keys and deletes them |
| Backup explainers (Inception, then xAI) | `npm run explainer:live-test` (or `-- xai`) | Inception and xAI APIs | 2 short paid calls, fixed mission data only |
| Mission queue (signed jobs, flow control) | QStash dev server + `node tests/smoke/queue-live.mjs` | Local QStash, agent box | 2 agent-box runs |
| Postman Live folder | `npm run api:test:live -- --env-var idToken=<emulator token>` | Agent box | 1 agent-box run |
| Enforced CSP on the production build | `npm run build`, start `node dist/server.cjs` with `NODE_ENV=production`, then `node tests/smoke/csp.mjs` | Local server; loads Google's sign-in page | Free |
| Break-and-fix incidents | `node tests/smoke/incidents-live.mjs` against `npm run dev:emulator` | Agent box, maybe one explainer call | 4 agent-box runs |
| Run replay (per-command check states) | `npx tsx --env-file=.env scripts/replay-live-test.mjs` | Throwaway lab box | 1 box run |
| Labs screens against the real sandbox | `BASE_URL=... npx tsx tests/smoke/labs-live.mjs` against `npm run dev:emulator` | Throwaway lab boxes | 2 box runs |
| Postman Contract folder | `npm run api:test` (add `--env-var idToken=...` for the signed-in requests) | Local server only | Free |

### Queue mode on this machine

QStash only delivers to a public HTTPS address. Until the backend is deployed, use Upstash's local dev server.

1. Install the dev server once, in a scratch folder (not the repo): `npm install @upstash/qstash-cli`. npm holds back its postinstall step, so run `node node_modules/@upstash/qstash-cli/install.js`. That step only downloads the official binary from `artifacts.upstash.com`.
2. Start it on a free port: `qstash dev -port 8089`. It prints a local URL, token and two signing keys. These are fixed development values, not your account's keys.
3. Start the app **from Bash**:
   ```bash
   QSTASH_URL=http://127.0.0.1:8089 QSTASH_TOKEN=<dev token> \
   QSTASH_CURRENT_SIGNING_KEY=<dev key> QSTASH_NEXT_SIGNING_KEY=<dev key> \
   MISSION_JOB_BASE_URL=http://localhost:3011 \
   UPSTASH_REDIS_REST_URL= UPSTASH_REDIS_REST_TOKEN= PORT=3011 npm run dev:emulator
   ```
   `GET /api/labs/missions` must report `queued: true`.
4. Run the tests, then stop the app, the dev server and the Auth Emulator (port 9099 can outlive its parent). Check the agent box is clean: no run folders, no `moto_server`, and 0 `cloudmaster-lab` boxes.

### Running unit tests on Windows

Run vitest from a working directory with an **uppercase** drive letter (`C:\...`), for example from PowerShell. From a `c:\...` working directory (the VS Code workspace path, and the Bash tool here), vitest loads itself twice and every file fails with "Cannot read properties of undefined (reading 'config')" or "failed to find the current suite". CI (Linux) is not affected.

## Results, 2026-12-02 (after #16 and #18 merged)

- **Redis, 16/16.**
  - 6 processes raced for one lock: exactly one won and the other 5 saw "busy".
  - When a holder's TTL expired, a new holder took the lock, and the late holder could not release it.
  - 30 concurrent appends to a list capped at 20: indexes 0 to 19 were each given out once, and the other 10 were refused as full.
  - The list expires on its own. No test keys were left.
- **Explainers.** Both used the production prompt (fixed mission data, no learner text). Neither wrote out the full solution, though both named the commands to use.
  - Inception `mercury-3`: answered in 1.3 s, 4 sentences.
  - xAI `grok-4.20-0309-non-reasoning`: answered in 1.0 s, 3 sentences.
- **Queue, 8/8.**
  - Two learners submitted at the same moment. Both got 202 "via qstash", and the inline `/run` returned 409.
  - Signed jobs were delivered by the QStash dev server and verified by the job route.
  - Both attempts passed. Their box runs did not overlap (one ended before the other started).
  - Both stored answers were cleared in the database.
- **Postman.**
  - Live folder: 6 requests, 8 assertions, 0 failures (in queue mode, "Start grading" correctly answered 409).
  - Contract folder in queue mode: 20 requests, 27 assertions, 0 failures.
- **Real QStash.** The account token works (`GET /v2/schedules`: 200, 0 schedules). Delivery to a deployed URL is still untested (it needs the Cloud Run deploy).
- **Afterwards.** Agent box: 0 run folders, no mock server, 0 throwaway boxes.

## Results, 2026-12-02 (incidents)

- **Incidents, 4/4**, delivered by the local QStash dev server into the agent box: a look-only run failed 2 of 3 checks (0 XP, Gemini explanation); two fixes within par paid 140 XP; a fix over par paid 100 XP. 6.7 to 14.5 s per run.
- **One run through the screen:** signed in with the emulator account, resolved an incident, Live Box showed commands and checks, +140 XP.
- **Screens, 22/22** (`tests/smoke/labs.mjs`, simulated sandbox replies; desktop and dark phone profile).
- **Postman Contract:** 27/27.
- **Afterwards:** agent box 0 run folders, no mock server, 0 throwaway boxes.

## Results, 2026-12-02 (Template Doctor Pro, phase 1)

- **On this machine** (cfn-lint and moto in a local Python environment, same runner scripts): all three template challenges fail as shipped and pass when healed, with 0 lint errors; the mock created each healed stack.
- **Screens, 32/32** (`npx tsx tests/smoke/labs.mjs`, simulated sandbox replies; desktop and dark phone profile). Postman Contract 29/29.
- **Not tested:** the new runners inside an Upstash box.

## Results, 2026-12-03 (War Room)

- **Screens, 57/57** (`tests/smoke/warroom.mjs`, AI replies simulated; desktop, 768 px tablet and dark phone profile). Labs screens still 44/44.
- **Not tested:** a real Gemini answer through "Ask the agent why"; a signed-in learner with cloud-synced memory; real phones.

## Owner results

- 2026-12-02 (agent check): on `aws-google-final.pages.dev` the Google pop-up closes with `auth/unauthorized-domain`. Sign-in works only on domains listed in Firebase.
- 2026-12-02: the owner reports the app was tested on mobile and Google sign-in works. Device, browser, address used and CSP console output were not recorded.

## CSP sign-in check (written before #20 merged; the real sign-in is still unrecorded)

`main` already enforces the policy, so the branch step below is no longer needed: run a server from `main` and start at step 2.

1. On branch `sec/csp-enforce`, stop any running dev server, then in PowerShell: `$env:CSP_MODE='enforce'; npm run dev`.
2. Open `http://localhost:3000`, sign in with Google, change something, reload, sign out.
3. The browser console should show no "Content Security Policy" message. Then `Remove-Item Env:CSP_MODE`.

## Only the owner can do these

### Real Google sign-in (also unblocks the CSP switch)

1. `npm run dev` (not the emulator) and open `http://localhost:3000`.
2. Sign in with Google using a real account.
   - If the pop-up closes at once, `localhost` is missing from Firebase Console → Authentication → Settings → Authorized domains.
3. Check:
   - The header shows your name.
   - Progress saves (change something, reload, and it is still there).
   - Sign-out clears the device.
   - The browser console shows no CSP report for the Google pop-up.
4. Tell the agent the result. Only then can `CSP_MODE=enforce` be considered.

### Real phones

The iOS app has never been built in Xcode. For now, test the web app on a phone over the local network:

1. `npm run dev` (it already listens on every network interface) and open `http://<laptop-ip>:3000` on the phone, on the same Wi-Fi. Windows Firewall may ask to allow Node on private networks. Google sign-in will not work at a LAN address (the domain isn't authorized), so test as a guest.
2. Check:
   - Today loads.
   - A Daily Run plays with sound and with mute.
   - Professor Missions opens, and the Live Box scrolls only inside its own panel.
   - Dark mode works.
   - The bottom navigation sits above the home bar.
   - Text inputs do not zoom on focus.
3. Note the phone model, the browser and anything that looks wrong, with a screenshot.

A native build (haptics, Sign in with Apple, the privacy manifest) needs a Mac with Xcode and the Apple Developer account.

## Template Doctor AI help (paid; each run needs the owner's yes)

Start the app with the switch on for this run only, so nothing is saved to `.env`:

```sh
DOCTOR_AI=on DOCTOR_AI_DAILY_USD=0.25 PORT=3015 npm run dev
```

It also needs the Upstash Redis, Box, DeepSeek and xAI settings already in `.env`.

1. Labs, Template Doctor, sign in, **Load a sick example**, **Run checkup**.
2. **Practice deploy** (first real run of the phase 1 runner inside a box).
3. **Get a hint** once, then **Fix it with AI** once.
4. Repeat step 3 with `DOCTOR_PROVIDERS=xai` to check the second provider.
5. Confirm no lab boxes are left over.

Worst case reserved per fix call is about 1 cent on `deepseek-flash` and 2 to 3 cents on `grok-4.3` (published prices, not measured). Sandbox compute is billed separately.

### Run of 2026-12-02 (owner's yes; built-in sick example; AI spend capped at $0.25)

| Step | Result |
| :--- | :--- |
| Checkup in a throwaway box | 6.8 s; 1 linter error, 1 warning, 7 failing rules |
| Practice deploy in a throwaway box | 5.9 s; stack created, bucket and role found in the mock |
| DeepSeek (`deepseek-flash`) hint, fix | 8.5 s, 14.7 s; proven on attempt 1 |
| xAI (`grok-4.3`) hint, fix | 10.3 s, 22.3 s; proven on attempt 1 |
| Boxes afterwards | Only the two kept boxes |

Both providers added a lifecycle rule that **deletes objects** (365 and 90 days). After the run the prompt was changed to ask for storage-class transitions, and the screen now warns about any added deletion. **That change has not been run against a model.** Provider cost was not read from their dashboards. Upstash compute for the whole month so far: about $0.01.

## Results, 2026-12-03 (sandbox boundary, PR #34)

Run with the owner's request, against new disposable boxes restored from the lab snapshot and the real Upstash Redis. The kept agent box was never addressed: its id was overridden with a disposable box's id. All boxes created were deleted afterwards.

| Check | Result |
| :--- | :--- |
| S3, incident, IAM, template checkup and practice deploy labs as the restricted identity | passed |
| Old identity with a variable in a file argument | read a synthetic private canary file (the reported escape) |
| Same with the new server rules | refused |
| Same under the restricted identity with the rules bypassed | permission denied; public system files stay readable |
| Restricted identity | no `sudo`, no inherited environment, cannot read another run's folder |
| Leftovers of a simulated crash; a still-running runner | swept before the next run; ended |
| Lab port taken by an unknown server | no grade; box kept out of use, run moved to a throwaway box; recovered after |
| Redis lock | second holder refused, owner-only release, expiry takeover, throwaway box while held |

24 of 24 passed. Not covered: the kept agent box, a box that arrives after a timeout, the reaper, QStash delivery. Cost was not read from the provider dashboard.

### Box secrets (same day)

A separate short-lived box with outbound access to one host: `mercury-3` answered a request that carried no key in the box; the attached header was not found inside the box by a root search of processes, environments and files; another host was blocked; an unprivileged process could still use the attached header. See [BOX_PLATFORM.md](BOX_PLATFORM.md), Secrets. One earlier reply had no text with a 200-token cap; a 600-token cap answered.
