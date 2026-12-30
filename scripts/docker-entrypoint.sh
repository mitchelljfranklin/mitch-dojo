#!/bin/sh
# Container entrypoint: migrate -> seed (once) -> serve.
# POSIX sh (dash on debian-slim) - keep ASCII-only and dash-compatible.

set -u

fail() {
  echo "Entrypoint: $1" >&2
  exit 1
}

# Compose files do not set SKIP_SEED - every referenced variable needs a
# default expansion or `set -u` kills the script (restart loop).
DATABASE_PROVIDER="${DATABASE_PROVIDER:-postgres}"
SKIP_SEED="${SKIP_SEED:-false}"
SEED_MARKER_PATH="${SEED_MARKER_PATH:-/app/.storage/.seeded}"
PRISMA_CLI="./node_modules/.bin/prisma"

echo "Entrypoint: starting (DATABASE_PROVIDER=${DATABASE_PROVIDER})..."

# --- migrate ---
if [ "${DATABASE_PROVIDER}" = "pglite" ]; then
  echo "Entrypoint: checking the embedded database engine..."
  node scripts/pglite-engine.mjs --gate || fail "embedded database needs the one-time engine migration (see the instructions above)"
  echo "Entrypoint: applying migrations to the embedded database..."
  node scripts/migrate-pglite.mjs || fail "embedded migration failed"
else
  echo "Entrypoint: applying prisma migrations..."
  "${PRISMA_CLI}" migrate deploy || fail "prisma migrate deploy failed"
fi

# --- seed (once, marker-file guarded) ---
if [ "${SKIP_SEED}" = "true" ]; then
  echo "Entrypoint: seed skipped (SKIP_SEED=true)."
elif [ -f "${SEED_MARKER_PATH}" ]; then
  echo "Entrypoint: seed already applied."
else
  echo "Entrypoint: seeding default settings and system roles..."
  if "${PRISMA_CLI}" db seed; then
    touch "${SEED_MARKER_PATH}" || fail "could not write the seed marker at ${SEED_MARKER_PATH}"
    echo "Entrypoint: seed complete."
  else
    fail "seed failed - settings and system roles are incomplete; fix the cause and restart the container"
  fi
fi

# --- serve ---
echo "Entrypoint: starting server..."
exec node server.js
