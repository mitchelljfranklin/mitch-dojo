# Migrating Lite Mode to PostgreSQL 18

Lite (embedded) installs created before the PGlite 0.5 upgrade keep their data in a **PostgreSQL 17** directory. The current image ships **PostgreSQL 18**, which cannot open a PostgreSQL 17 data directory. Nothing is lost: the old data stays in place, and the container refuses to start until you authorise a one-time dump/restore.

This affects lite mode only. Server mode (external PostgreSQL 17) is unchanged.

## What the migration does

1. Snapshots the `pglite_data` volume into `pglite_backups`.
2. Copies the database into a staging directory — the original is never opened.
3. Exports it with the legacy engine (PGlite 0.4.6).
4. Restores it into a fresh PostgreSQL 18 database and verifies every table, row count, sequence and the migration ledger.
5. Writes an engine marker and swaps the verified copy into place.

It runs **once**. After that, restarts are a no-op.

## Authorise it

Add one line to the `app` service environment in your compose file:

```yaml
PGLITE_AUTO_MIGRATE: pg18
```

Then pull and start:

```bash
docker compose -f docker-compose.lite-pull.yml pull
docker compose -f docker-compose.lite-pull.yml up -d
docker logs -f <app-container>
```

Expected log:

```text
Entrypoint: checking the embedded database engine...
Migrating PGlite data at /app/.data/pglite
Pre-migration snapshot: /app/.data/backups/pglite-backup-...
Source: PostgreSQL 17 (template1), 37 tables, 36 migrations
Dumped 654048 bytes
Restored into PostgreSQL 18
Verified 37 tables, 36 migrations
Migration complete: PostgreSQL 17 -> 18 (37 tables)
Entrypoint: applying migrations to the embedded database...
Applied 1 migration(s).
Entrypoint: starting server...
```

`PGLITE_AUTO_MIGRATE` can stay in the compose file — it is ignored once the database is on PostgreSQL 18.

## Check without changing anything

```bash
docker compose -f docker-compose.lite-pull.yml run --rm --no-deps \
  --entrypoint node app scripts/pglite-engine.mjs --check
```

`--entrypoint node` skips the container entrypoint, so this only prints the
report — it does **not** boot the app, migrate, seed or serve. The report shows
the current `PG_VERSION`, the engine marker, the planned action and the
installed versions.

## If the migration stops

The container **stays down** on failure rather than retrying. The log names the cause and the snapshot taken beforehand, and a failure marker is written to the storage volume. The existing database is not modified.

Fix the cause (usually disk space), then retry with:

```yaml
PGLITE_MIGRATE_RETRY: "1"
```

Start again and remove the variable after it succeeds. Deleting the failure marker has the same effect.

## Disk space and downtime

The migration needs roughly **2.2× the database size** free in the `pglite_data` volume, plus the snapshot in `pglite_backups`. Expect downtime from a few seconds to a few minutes depending on size; the container is not serving during the migration.

## Rollback

- **Before the migration succeeds:** the original directory is untouched. Remove the opt-in and start the previous image again.
- **After it succeeds:** a pre-migration snapshot remains in `pglite_backups`. Rolling the image back requires restoring that snapshot first (while the container is stopped). An older image cannot read a PostgreSQL 18 directory and would start empty — this is exactly the failure the new guard prevents, but older images do not have the guard.

Keep the snapshot until you are satisfied with the upgrade.

## Why this is a manual step

PGlite 0.4 moved the application database from `template1` to `postgres`, and 0.5 moved the embedded engine from PostgreSQL 17 to 18. Both changes break in-place upgrades: the engine can open the directory and see an empty database, which would silently start a fresh install. The gate and the migration exist so that cannot happen.

See [Lite Mode](./lite) for normal operation and [Dual-Mode Database](../advanced/dual-mode-database) for the engine policy.
