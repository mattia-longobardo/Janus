#!/usr/bin/env bash
# Start a throwaway Janus (FastAPI + Next.js production build) for the Playwright suite.
# No network provider is configured, so nothing is ever written to Pi-hole or UniFi.
# Needs JANUS_E2E_DATABASE_URL (postgresql+psycopg://...) to a database the run may wipe.
# E2E_FIRST_RUN=1 starts an instance without users, for `npm run e2e:first-run`; it needs a database of its own.
set -euo pipefail
# Build first: (cd frontend && npm run build).
cd "$(dirname "$0")/../.."
: "${JANUS_E2E_DATABASE_URL:?set JANUS_E2E_DATABASE_URL to a disposable database}"
FIRST_RUN="${E2E_FIRST_RUN:-}"
offset=$(( ${FIRST_RUN:+10}+0 ))
API_PORT="${E2E_API_PORT:-$((18000 + offset))}"
WEB_PORT="${E2E_WEB_PORT:-$((13000 + offset))}"
export E2E_FAULTS_PORT="${E2E_FAULTS_PORT:-$((19000 + offset))}" # and the next one, for the database relay
rand() { head -c 32 /dev/urandom | base64 | tr -d '/+=' ; }

export PYTHONPATH="$PWD/backend"
export JANUS_DATABASE_URL="$JANUS_E2E_DATABASE_URL"
export JANUS_INTERNAL_TOKEN="$(rand)" JANUS_SECRET_KEY="$(rand)" AUTH_SECRET="$(rand)"
export JANUS_PIHOLE_PASSWORD="" JANUS_DHCP_PROVIDER="none" JANUS_DNS_PROVIDER="none"
export JANUS_SMTP_HOST="" JANUS_GOTIFY_URL="" JANUS_REDIS_URL="redis://127.0.0.1:1/0"
export BACKEND_URL="http://127.0.0.1:${API_PORT}" AUTH_URL="http://127.0.0.1:${WEB_PORT}"
unset JANUS_ADMIN_USERNAME JANUS_ADMIN_PASSWORD
[ -n "$FIRST_RUN" ] || export JANUS_ADMIN_USERNAME="${E2E_ADMIN_USER:-e2eadmin}" JANUS_ADMIN_PASSWORD="${E2E_ADMIN_PASSWORD:-e2e-Password-1}"
# An IdP on a closed loopback port: exercises the "provider unreachable" path (F27).
export AUTH_AUTHENTIK_ID="e2e" AUTH_AUTHENTIK_SECRET="e2e" AUTH_AUTHENTIK_ISSUER="http://127.0.0.1:9/application/o/janus/"

psql "${JANUS_DATABASE_URL/+psycopg/}" -qc 'DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS auth CASCADE; CREATE SCHEMA public;'
(cd backend && uv run --no-project --python 3.12 --with-requirements requirements.lock alembic upgrade head)
(cd frontend && node scripts/migrate-auth.mjs)
if [ -z "$FIRST_RUN" ]; then
  (cd frontend && node e2e/seed-users.mjs)
  (cd backend && uv run --no-project --python 3.12 --with-requirements requirements.lock python ../frontend/e2e/seed.py)
fi

# The app reaches the database through a relay the tests can cut.
node frontend/e2e/faults.mjs &
faults=$!
export JANUS_DATABASE_URL="$(sed -E "s#@[^/]+/#@127.0.0.1:$((E2E_FAULTS_PORT + 1))/#" <<<"$JANUS_E2E_DATABASE_URL")"

(cd backend && exec uv run --no-project --python 3.12 --with-requirements requirements.lock \
  uvicorn app.main:app --host 127.0.0.1 --port "$API_PORT" --log-level warning) &
api=$!
# Same layout as the image: standalone server with static assets and public/ copied next to it.
cp -r frontend/.next/static frontend/.next/standalone/.next/ && cp -r frontend/public frontend/.next/standalone/
(cd frontend/.next/standalone && PORT="$WEB_PORT" HOSTNAME=127.0.0.1 exec node server.js) &
web=$!
trap 'kill "$api" "$web" "$faults" 2>/dev/null' EXIT INT TERM
wait -n "$api" "$web" "$faults"
