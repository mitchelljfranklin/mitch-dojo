# Lite Mode (Embedded)

A **single container** with an embedded PostgreSQL (PGlite) — no external database service. Ideal for a Raspberry Pi, a small VPS, or a homelab box.

## Start

```bash
docker compose -f docker-compose.lite.yml up -d --build
# … or the pre-built image (no build tools needed):
docker compose -f docker-compose.lite-pull.yml up -d
```

One container, embedded database, data in the `pglite_data` volume (which **must** remain a mounted volume — it's your entire database). All environment values are inline in the compose file — edit the three `change-me` secrets before exposing the app publicly.

## Startup sequence

Strictly **migrate → backup → seed → serve**:

1. `scripts/migrate-pglite.mjs` applies the canonical migration SQL with a checksum ledger (Prisma's migrate CLI cannot drive PGlite directly).
2. Before every migration run, the database is snapshotted into the `pglite_backups` volume (last 3 kept).
3. Seeding runs once (idempotent, marker file).
4. The app serves.

Because the embedded DB is single-process, only the app ever touches the data directory — that's what makes updates safe.

## Updating a lite deployment

Updates are safe — stop, pull/rebuild, start:

```bash
docker compose -f docker-compose.lite.yml pull   # or git pull
docker compose -f docker-compose.lite.yml up -d --build
```

If an update fails midway, restore the newest pre-migration snapshot:

```bash
docker compose -f docker-compose.lite.yml down
docker run --rm -v mitch-dojo_pglite_data:/data -v mitch-dojo_pglite_backups:/backups alpine \
  sh -c "rm -rf /data/* && cp -a /backups/pglite-backup-<newest>/. /data/"
docker compose -f docker-compose.lite.yml up -d
```

(Adjust volume names to your project's prefix — check with `docker volume ls`.)

### PostgreSQL major versions

A PGlite release that changes the embedded PostgreSQL major version (for example PostgreSQL 17 → 18) **cannot open the previous data directory** — the engine reports `PGlite failed to initialize properly` and the snapshot restore above does not help, because the snapshot is in the old format. PGlite 0.4 also changed which database the app uses (0.3 stored it in `template1`, 0.4 opens `postgres`), so an engine bump can show an **empty** app even though the data is still there.

Mitch-Dojo therefore pins the PGlite runtime to the **0.3.x** line. Upgrading across either boundary is a deliberate data migration, never a routine image update — export first, then move the data into a clean database.

As a safety net, the container refuses to start when it finds an empty database on a deployment that has already been seeded (`ALLOW_EMPTY_DATABASE=1` overrides this if an empty database is genuinely intended). If that happens, stop the container, check that `DATABASE_DIR` points at the volume holding your database, and restore the newest pre-upgrade snapshot from `pglite_backups` if needed — see [Backups](./backups).

### Stale lock after an unclean stop

If the container is killed rather than stopped (power loss, `docker kill`, the OOM killer), PGlite leaves a `postmaster.pid` in the volume. The next start aborts with `RuntimeError: Aborted()` because the engine treats the file as another server owning the directory. It is a lock file, not data.

Stop every container using the volume, confirm with `docker ps -a --filter volume=<volume>`, then remove it:

```bash
docker run --rm -v <volume>:/v alpine:3 rm -f /v/postmaster.pid
```

Never remove it while a container is running against the volume — PGlite is single-process, and a second opener can corrupt the directory.

## Operational notes

- **PGlite is real PostgreSQL** — enums, JSON, and array columns behave exactly as in server mode. The schema never forks between modes; switching is a single environment variable.
- **No TCP access to the database** — pgAdmin/BI tools can't connect directly. Backups are stop-copy-start of the data directory (see [Backups](./backups)).
- **Single connection** — queries run serially. That's fine for a single dojo; the platform is sized for it.
- **Set `TZ` to the dojo's time zone** (the compose files default to `Australia/Brisbane`) — there is no in-app timezone setting, and check-in, reminders, and analytics all key off the server's local day. See the [time zone note](./docker#time-zone).
- Full dual-mode details: [Dual-Mode Database](../advanced/dual-mode-database).
