# Lite Mode (Embedded)

A **single container** with an embedded PostgreSQL (PGlite) — no external database service. Ideal for a 64-bit Raspberry Pi (arm64), a small VPS, or a homelab box. The published image is multi-architecture (`linux/amd64` and `linux/arm64`).

## Start

Create a `.env` (or export the variables) with `AUTH_SECRET`,
`APP_ENCRYPTION_KEY` and `CRON_SECRET`, each generated with
`openssl rand -hex 32`; Compose refuses to start when any is missing:

```bash
cat > .env <<EOF
AUTH_SECRET=$(openssl rand -hex 32)
APP_ENCRYPTION_KEY=$(openssl rand -hex 32)
CRON_SECRET=$(openssl rand -hex 32)
EOF
docker compose -f docker-compose.lite.yml up -d --build
# … or the pre-built image (no build tools needed):
docker compose -f docker-compose.lite-pull.yml up -d
```

One container, embedded database, data in the `pglite_data` volume (which **must** remain a mounted volume — it's your entire database).

## Startup sequence

Strictly **schema check → backup when pending → migrate → seed → serve**:

1. `scripts/migrate-pglite.mjs` checks the engine and applies the canonical migration SQL with a checksum ledger (Prisma's migrate CLI cannot drive PGlite directly).
2. When an existing database has pending migrations to apply, it is first snapshotted into the `pglite_backups` volume (last 3 kept). First runs and up-to-date boots skip the snapshot, so backups are not rotated on every container start.
3. Seeding runs once (idempotent, marker file). If migration or seeding fails, the container exits instead of serving incomplete data; fix the cause and start it again.
4. The app serves.

Because the embedded DB is single-process, only the app ever touches the data directory — that's what makes updates safe.

## Updating a lite deployment

Updates are safe — stop, pull/rebuild, start:

```bash
docker compose -f docker-compose.lite.yml pull   # or git pull
docker compose -f docker-compose.lite.yml up -d --build
```

Published images record the tagged commit in Admin → Health automatically. For a local source build you can stamp a 7–40 character hex commit SHA with `BUILD_COMMIT=$(git rev-parse --short HEAD) docker compose -f docker-compose.lite.yml up -d --build`; anything else, or no value, shows as unknown.

Existing checkouts from before the required-secret change must create a `.env`
(or export values) with `AUTH_SECRET`, `APP_ENCRYPTION_KEY` and `CRON_SECRET`
before starting; Compose refuses to start when any is missing. **Reuse your
existing `APP_ENCRYPTION_KEY`** from the old compose file — changing it makes
previously stored SMTP, OAuth2 and cloud-storage secrets undecryptable until
they are re-entered.

If an update fails midway, restore the newest pre-migration snapshot:

```bash
docker compose -f docker-compose.lite.yml down
docker run --rm -v mitch-dojo_pglite_data:/data -v mitch-dojo_pglite_backups:/backups alpine \
  sh -c 'rm -rf /data/* /data/.[!.]* /data/..?* && cp -a /backups/pglite-backup-<newest>/. /data/'
docker compose -f docker-compose.lite.yml up -d
```

(Adjust volume names to your project's prefix — check with `docker volume ls`.)

### PostgreSQL major versions

PGlite major releases change the embedded PostgreSQL version, and the data directory cannot be opened across that boundary. PGlite 0.4 also moved the application database from `template1` (0.3) to `postgres`, so the engine can open a directory and see an **empty** database even though the data is still there.

The runtime ships **PostgreSQL 18**. A lite install created on PostgreSQL 17 (0.3 or 0.4) must be migrated once: the container refuses to start until you add `PGLITE_AUTO_MIGRATE: pg18` to the compose file. A data directory whose engine marker names a different PGlite series or PostgreSQL major is also refused rather than opened. See [Migrating Lite Mode to PostgreSQL 18](./pglite-pg18-migration).

As a second safety net, the container also refuses to start when it finds an empty database on a deployment that has already been seeded (`ALLOW_EMPTY_DATABASE=1` overrides this if an empty database is genuinely intended). If that happens, stop the container, check that `DATABASE_DIR` points at the volume holding your database, and restore the newest pre-upgrade snapshot from `pglite_backups` if needed — see [Backups](./backups).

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
