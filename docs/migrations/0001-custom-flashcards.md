# Production migration 0001: `user_progress.custom_flashcards`

| | |
| :--- | :--- |
| File | `drizzle/0001_tired_betty_ross.sql` |
| Change | `ALTER TABLE "user_progress" ADD COLUMN "custom_flashcards" text DEFAULT '[]' NOT NULL;` |
| Type | Additive. No data is rewritten or removed. |
| Needed by | The backend that includes account-owned custom flashcards. Apply it **before** that backend goes live. |
| Compatibility | The previous backend ignores the column, so migrating first is safe. |
| Status | Owner approved 2026-12-02. Rehearsed on local scratch databases (9 of 9 checks). **Never run against a hosted database: none exists yet.** |

Commands below assume the Cloud SQL setup in [deploy-cloud-run.md](../deploy-cloud-run.md). Replace `INSTANCE`, `STAGING_INSTANCE`, `PROJECT`, `REGION` and `IMAGE` with your values. They have not been run against Google Cloud.

If this is the **first** deploy, the database is empty: `node dist/migrate.cjs` creates everything including this column, and only steps 3 and 4 matter.

## 1. Backup

```bash
gcloud sql backups create --instance=INSTANCE --project=PROJECT --description="before-0001"
gcloud sql backups list --instance=INSTANCE --project=PROJECT --limit=3   # status must be SUCCESSFUL; note the ID
```

Stop here if the backup did not succeed.

## 2. Staging run

Restore that backup into a staging instance (never the production one), then migrate it.

```bash
gcloud sql backups restore BACKUP_ID --backup-instance=INSTANCE --restore-instance=STAGING_INSTANCE --project=PROJECT
gcloud run jobs deploy cm-migrate-staging --image=IMAGE --command=node --args=dist/migrate.cjs --region=REGION --project=PROJECT \
  --set-cloudsql-instances=PROJECT:REGION:STAGING_INSTANCE   # plus the SQL_* and SQL_ADMIN_* settings for staging
gcloud run jobs execute cm-migrate-staging --region=REGION --project=PROJECT --wait
```

Check on staging:

```sql
select column_name, column_default from information_schema.columns
 where table_name = 'user_progress' and column_name = 'custom_flashcards';      -- one row, default '[]'
select count(*) from user_progress;                                              -- same as before
select count(*) from drizzle.__drizzle_migrations;                               -- 2
```

Then point a staging backend at it, sign in, create a flashcard, sign out and back in, and confirm the card returns.

A current image applies every migration in `drizzle/`, so the last query returns more than 2; compare it with the number of files there.

## 3. Production run

Run the same job against `INSTANCE` (separate job name, production settings), then repeat the three queries. Running it twice is safe: applied migrations are recorded.

## 4. Deploy the backend, then watch

Deploy the new backend. Watch for `Failed to fetch progress` or `Failed to save progress` in the logs and for 500s on `/api/progress`.

## Rollback

Preferred: **roll back the backend only** and leave the column. The old backend ignores it and no data is lost.

Remove the column only if you must. This deletes any custom flashcards synced since the migration.

```sql
begin;
alter table user_progress drop column custom_flashcards;
delete from drizzle.__drizzle_migrations where id = (select max(id) from drizzle.__drizzle_migrations);  -- only if 0001 is the newest
commit;
```

Restoring the backup from step 1 is the last resort: it also discards all progress saved after the backup.

## Rehearsal record (2026-12-02, local PostgreSQL 18)

Old schema from `0000`; learner row added; `pg_dump` backup; `0001` applied; existing row unchanged with `[]`; second run no-op; old-style insert still works; rollback keeps rows; re-apply works; backup restores into an empty database. Both scratch databases were dropped.
