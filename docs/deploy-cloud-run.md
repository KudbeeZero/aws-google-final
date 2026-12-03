# Deploying the backend to Google Cloud Run (runbook)

Status: **prepared, not executed.** Nothing here has been run against a real GCP project. It needs the owner to provide a
GCP project and approve each cloud action (see "Owner approvals" in [AGENTS.md](../AGENTS.md)). Verified locally so far: the
first migration was checked to build its tables from an empty database and re-run safely (later migrations, including `0002`, have not been rehearsed the same way), the bundled `dist/migrate.cjs` runs under plain Node,
and the production bundle `dist/server.cjs` starts and serves the app, legal pages and guarded APIs. **Not verified:** the Docker
image build itself (Docker is not installed on the dev laptop; the `image` job in `.github/workflows/ci.yml` is the first real
build) and anything on Cloud Run or Cloud SQL.

## 0. What gets deployed

| Piece | Where | Notes |
| :--- | :--- | :--- |
| Web app + API | Cloud Run service built from the `Dockerfile` | One container serves the built React app and `/api/*`; reads `PORT` |
| PostgreSQL | Cloud SQL for PostgreSQL | Progress, chat, workforce memory, leaderboard, entitlements, analytics |
| Sign-in and Firestore | Firebase (already live) | Project `gen-lang-client-0332806399`; rules still to deploy |
| Rate limits, audio cache, vectors, sandboxes | Upstash (already live) | Redis, Blob, Vector, Box, QStash; see section 3 for variables and section 5 for the hygiene schedule |
| Web hosting of the static bundle | Cloudflare Pages (already builds on every push) | Optional; the Cloud Run container also serves the bundle |

## 1. Prerequisites

1. A GCP project with billing, and these APIs enabled: Cloud Run, Cloud SQL Admin, Secret Manager, Artifact Registry, Cloud Build.
2. `gcloud` installed and logged in (`gcloud auth login`, `gcloud config set project <PROJECT_ID>`).
3. A region (for example `us-central1`) used for everything below.

## 2. Cloud SQL

```bash
gcloud sql instances create cloudmaster-db --database-version=POSTGRES_16 --region=$REGION --tier=db-f1-micro
gcloud sql databases create awsccp --instance=cloudmaster-db
gcloud sql users create cm_app   --instance=cloudmaster-db --password="<app password>"
gcloud sql users create cm_admin --instance=cloudmaster-db --password="<admin password>"
```

`cm_admin` runs migrations; `cm_app` is what the running service uses (the migration step grants it table and sequence rights).
Cost note: `db-f1-micro` is the cheapest tier; check current pricing before creating anything.

## 3. Secrets

Create each as a Secret Manager secret and mount it as an env var on the service (never bake them into the image):
`GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `SQL_PASSWORD` (cm_app), `SQL_ADMIN_PASSWORD` (cm_admin), `UPSTASH_REDIS_REST_URL`,
`UPSTASH_REDIS_REST_TOKEN`, `UPSTASH_BLOB_TOKEN`, `UPSTASH_VECTOR_REST_URL`, `UPSTASH_VECTOR_REST_TOKEN`,
`UPSTASH_BOX_API_KEY`, `BOX_LAB_SNAPSHOT_ID`, `AGENT_BOX_ID`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`,
`QSTASH_NEXT_SIGNING_KEY`, optionally `INCEPTION_API_KEY`, `XAI_API_KEY`, `DEEPSEEK_API_KEY` (only with `DOCTOR_AI=on`), and when Pro is live `REVENUECAT_WEBHOOK_SECRET`.
**Rotate the keys that were ever in `.env.example` first (ROADMAP A7).**

`MISSION_JOB_BASE_URL` (plain variable) is the service's own HTTPS URL; set it, with all three QStash secrets, after the first
deploy. Without Redis, run a single instance (`--max-instances=1`): the agent box lock and quotas depend on it.

Plain env vars: `NODE_ENV=production` (set by the Dockerfile), `TRUST_PROXY_HOPS=1` (Dockerfile), `SUPPORT_EMAIL`,
`LEGAL_ENTITY_NAME`, `CORS_ORIGINS` (only if a separate web origin calls the API). Leave `PRO_GATING` unset until real purchases
exist. **Never set `FIREBASE_AUTH_EMULATOR_HOST` in production** (the server ignores it there and logs an error).

Database connection from Cloud Run uses the Cloud SQL connector socket, so set `SQL_HOST=/cloudsql/<PROJECT>:<REGION>:cloudmaster-db`
(the `pg` driver accepts a socket directory as host) and add `--add-cloudsql-instances` on the service.

## 4. Build, migrate, deploy

```bash
# Build and push the image
gcloud artifacts repositories create cloudmaster --repository-format=docker --location=$REGION
gcloud builds submit --tag $REGION-docker.pkg.dev/$PROJECT/cloudmaster/app:v1

# Run migrations ONCE per release as a Cloud Run job (same image, different command)
gcloud run jobs create cloudmaster-migrate --image $REGION-docker.pkg.dev/$PROJECT/cloudmaster/app:v1 \
  --region $REGION --command node --args dist/migrate.cjs \
  --set-cloudsql-instances $PROJECT:$REGION:cloudmaster-db \
  --set-env-vars SQL_HOST=/cloudsql/$PROJECT:$REGION:cloudmaster-db,SQL_DB_NAME=awsccp,SQL_USER=cm_app,SQL_ADMIN_USER=cm_admin \
  --set-secrets SQL_ADMIN_PASSWORD=SQL_ADMIN_PASSWORD:latest
gcloud run jobs execute cloudmaster-migrate --region $REGION --wait

# Deploy the service
gcloud run deploy cloudmaster --image $REGION-docker.pkg.dev/$PROJECT/cloudmaster/app:v1 --region $REGION \
  --allow-unauthenticated --add-cloudsql-instances $PROJECT:$REGION:cloudmaster-db \
  --set-env-vars SQL_HOST=/cloudsql/$PROJECT:$REGION:cloudmaster-db,SQL_DB_NAME=awsccp,SQL_USER=cm_app,SUPPORT_EMAIL=...,LEGAL_ENTITY_NAME=... \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest,SQL_PASSWORD=SQL_PASSWORD:latest,...   # one pair per secret above
```

Migrations are plain SQL in `drizzle/` and recorded in `drizzle.__drizzle_migrations`, so re-running the job is safe. To change the
schema: edit `src/db/schema.ts`, run `npm run db:generate`, commit the new SQL file, redeploy, run the job. **Never run
`npm run db:push` against production.**

## 5. After the first deploy (owner approvals needed)

1. `GET https://<service-url>/api/health` must report `database: "connected"` and `aiConfigured: true`.
2. Firebase: add the service domain to Authentication > Settings > Authorized domains; run `npm run firebase:rules` to deploy the
   hardened `firestore.rules` (needs the owner's go-ahead) and `npm run firebase:auth` if providers are not yet enabled.
3. Set the iOS build's `VITE_API_BASE_URL` to the service URL (`npm run cap:sync`).
4. Point App Store Connect's Privacy Policy and Support URLs at `https://<service-url>/privacy` and `/support`.
5. Run `SMOKE_AI=0 BASE_URL=https://<service-url> npm run smoke`.
6. Queue: set `MISSION_JOB_BASE_URL`, redeploy, then create a QStash schedule for the box-hygiene job (`/api/jobs/box-hygiene`).
   Creating it is a cloud action and needs the owner's yes. Then run `tests/smoke/queue-live.mjs` against real QStash.
7. Sandbox: the run boundary needs the lab snapshot's `sudo`, `setpriv`, `ss` and tools under `/home/boxuser`. If the snapshot
   is rebuilt, run one lab of each kind in a throwaway box before relying on it. System Status shows the kept box as
   degraded if it cannot be proved clean.
8. Optional: a custom domain with Cloud Run domain mapping; set a Cloud Run max-instances cap to bound cost.

## 6. Known limits and cleanup

- `.cache/agents` and `.cache/briefings` are regenerable AI text caches on the container's ephemeral disk; losing them on restart
  only costs a re-generation. The leaderboard now lives in PostgreSQL (`leaderboard_entries`).
- The server fails soft: with no database it falls back to local files and memory, so check `/api/health` after every deploy rather
  than assuming a 200 means the database is connected.
- Teardown when abandoning the project: delete the Cloud Run service and job, the Cloud SQL instance (it bills while it exists),
  the Artifact Registry repository and the secrets.
