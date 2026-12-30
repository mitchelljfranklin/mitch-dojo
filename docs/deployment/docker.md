# Docker Compose

The recommended production deployment: the app container plus PostgreSQL 17.

## Pre-built image (no build tools needed)

```bash
curl -O https://raw.githubusercontent.com/mitchelljfranklin/mitch-dojo/master/docker-compose.pull.yml
```

Create a `.env` beside the compose file with the required credentials and
secrets (each generated with `openssl rand -hex 32`). Compose refuses to start
when any of these is missing:

```bash
cat > .env <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 32)
AUTH_SECRET=$(openssl rand -hex 32)
APP_ENCRYPTION_KEY=$(openssl rand -hex 32)
CRON_SECRET=$(openssl rand -hex 32)
EOF
```

Then:

```bash
docker compose -f docker-compose.pull.yml up -d
```

This pulls the published image from GitHub Container Registry instead of building from source. Everything below applies identically.

## 1. Prepare the environment

```bash
git clone https://github.com/mitchelljfranklin/mitch-dojo.git
cd mitch-dojo
```

Generate the required values into a local `.env` (Compose reads it
automatically; keep it private and out of version control):

```bash
cat > .env <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 32)
AUTH_SECRET=$(openssl rand -hex 32)
APP_ENCRYPTION_KEY=$(openssl rand -hex 32)
CRON_SECRET=$(openssl rand -hex 32)
EOF
```

Use hex for `POSTGRES_PASSWORD` so it needs no URL-escaping inside `DATABASE_URL`.
The app secrets must each be 32+ characters. Postgres is not published to the
host — only the app container reaches it over the internal Compose network.

## 2. Start the stack

```bash
docker compose up -d --build
```

This starts:

- **app** - the Next.js standalone server (node:22.23.5-slim)
- **db** — PostgreSQL 17 with a persistent volume

The entrypoint applies `prisma migrate deploy` and seeds system roles + default settings once (idempotent, marker-file guarded), then serves. If migration or seeding fails, the container exits instead of serving incomplete data; fix the cause and start it again (seeding retries because the marker is only written after a successful seed).

## 3. First run

Open `http://localhost:3000` — the app redirects to first-run setup where you create the initial administrator account. Afterwards, configure the dojo under **Admin** (see the [configuration guide](../configuration/overview)).

## Updating

```bash
git pull
docker compose up -d --build
```

Migrations apply automatically on boot. Data lives in the named Postgres volume; rebuilds don't touch it. Published images record the tagged commit in Admin → Health automatically; for a local source build, stamp a 7–40 character hex commit SHA with `BUILD_COMMIT=$(git rev-parse --short HEAD) docker compose up -d --build` (anything else, or no value, shows as unknown).

### Upgrading from inline compose values

Older compose files embedded placeholder secrets and database credentials. Before
upgrading an existing checkout, create a local `.env` (or export the variables)
with `POSTGRES_PASSWORD`, `AUTH_SECRET`, `APP_ENCRYPTION_KEY` and `CRON_SECRET`:

- **Reuse your existing `APP_ENCRYPTION_KEY`** from the old compose file. A new
  value makes previously stored SMTP, OAuth2 and cloud-storage secrets
  undecryptable until they are re-entered.
- **Keep the existing database password on first upgrade.** A `db_data` volume
  created from the old compose file still has the `mitch` role password, so
  either set `POSTGRES_PASSWORD=mitch` initially and rotate deliberately, or
  rotate the role first:
  ```bash
  docker compose exec db psql -U mitch -d mitch_dojo \
    -c "ALTER USER mitch WITH PASSWORD '<new-url-safe-password>';"
  ```
  Then set the same URL-safe/hex value as `POSTGRES_PASSWORD` in `.env` and
  recreate the stack. Changing the `.env` password without updating the role
  makes the app fail to authenticate.
- **Postgres is no longer published to the host.** Connect from the host only
  through `docker compose exec db ...` (or temporarily publish a port yourself).

## Development database only

For local development against a real Postgres without running the app in Docker
(binds to `127.0.0.1:5432` with local dev credentials only):

```bash
docker compose -f docker-compose.db-only.yml up -d
```

## Data & volumes

| Volume | Contents |
|---|---|
| Postgres data volume | All records — students, attendance, belts, invoices |
| `DATA_STORAGE_PATH` mount | Uploaded files (photos, attachments, logo) |

Back up both — see [Backups](./backups).

## Environment reference

Required values are supplied by a local `.env` file or the shell environment
when Compose starts (there are no repository-known default secrets):

| Variable | Required? | Purpose |
|---|---|---|
| `POSTGRES_PASSWORD` | Yes | Postgres password for user `mitch` (hex recommended) |
| `DATABASE_URL` | Derived | `postgresql://mitch:<POSTGRES_PASSWORD>@db:5432/mitch_dojo` (set by the compose file) |
| `AUTH_SECRET` | Yes | Session signing secret (**min 32 chars**) |
| `APP_ENCRYPTION_KEY` | Yes | AES-256-GCM key for secrets at rest (**min 32 chars**) |
| `CRON_SECRET` | Yes | Protects `/api/cron/run` (**min 32 chars**, enforced) |
| `APP_URL` | Compose default `http://localhost:3000` | Public base URL (used in emails and public pages) |
| `DATA_STORAGE_PATH` | Compose default `/app/.storage/files` | File storage root |
| `TRUSTED_PROXY_COUNT` | Compose default `0` | Proxy hops for client-IP resolution |
| `TZ` | Compose default `Australia/Brisbane` | The dojo's IANA time zone — see the note below |

> **Compose refuses to start if `POSTGRES_PASSWORD`, `AUTH_SECRET`,
> `APP_ENCRYPTION_KEY` or `CRON_SECRET` is unset.** The container also refuses
> to start if `CRON_SECRET` is shorter than 32 characters. PostgreSQL is not
> exposed to the host by the production compose files.

## Time zone

The container's `TZ` **must match the dojo's time zone** — there is no in-app
timezone setting. Check-in ("today's classes"), session generation, the
attendance browser's default window, analytics day buckets, trial follow-up
windows, and reminder timing all key off the **server's local day**. With the
default UTC container timezone, a dojo east of UTC would see "No classes
today" on the check-in page for any class starting before the UTC day rolls
over (10am for UTC+10). Set `TZ` to your IANA zone (e.g. `Australia/Sydney`,
`Europe/London`, `America/New_York`) and recreate the container.

Health check: `GET /api/health` returns `200 {"status":"ok"}`.
