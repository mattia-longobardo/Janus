# Operations

## Deploy and update

    docker compose up -d --build

The `janus` container applies database migrations at start. The worker, sentinel and scanner wait for `janus` to be healthy. Every container has a health check and the `autoheal=true` label:

| Container | Healthy when |
|---|---|
| `janus` | `/api/health` (FastAPI) and `/api/healthz` (Next.js) answer |
| `janus-worker` | heartbeat file younger than 15 min |
| `janus-sentinel` | heartbeat file younger than 5 min (written after each ARP sweep) |
| `janus-scanner` | heartbeat file younger than 10 min |

Logs: `docker logs -f janus-worker` (same for the others). Rotation is 3 × 10 MB per container.

## Sync modes

| Mode | Behaviour |
|---|---|
| `dry-run` | Janus computes and logs the reservation diff; the DHCP provider is never written. Approve/block answer `enforcement: dry-run`. |
| `apply` | Reconcile writes the diff every 5 minutes; approve/block write at once and revoke leases. |

The switch happens only through the cutover procedure: see [runbooks/cutover.md](runbooks/cutover.md).

## CLI

Inside the `janus` container:

    docker exec -it janus python -m app.cli <command>

| Command | Purpose |
|---|---|
| `import-csv <file> [--dry-run]` | Import devices from a CSV export and infer group ranges |
| `sync [--apply [--force]]` | Show (or apply) the reservation diff of the DHCP provider now (generic). `--apply` is refused (exit 2) while the sync mode is `dry-run`; `--force` writes anyway, a deliberate operator override |
| `reseal [--quiet]` | Re-encrypt every stored secret with `JANUS_SECRET_KEY` (legacy values sealed with the `JANUS_INTERNAL_TOKEN` key). Idempotent; also run at every `janus` start. Exit 2 without `JANUS_SECRET_KEY`, 1 when some secret opens with neither key (it reads as unset: enter it again) |
| `sync-mode apply\|dry-run` | Switch enforcement for any DHCP provider (refused without one taking reservations); records a `sync.mode` event |
| `preflight` | Check that the DHCP cutover can start; non-zero exit while something blocks |
| `backup` | Save a Pi-hole Teleporter export and a Janus data dump to `janus/backups/<timestamp>/` |
| `cutover --pihole-password-env VAR` | Enable Pi-hole DHCP with the quarantine pool and switch Janus to `apply` |
| `rollback --pihole-password-env VAR` | Turn Pi-hole DHCP off (removing the guest range first) and switch Janus back to `dry-run`. If the guest range cannot be removed, DHCP is still turned off and Janus still goes to `dry-run`, but the command fails and leaves `app_sudo` on: run it again or remove the `dhcp-range=tag:guest,...` line in Pi-hole |

When the current DHCP provider can serve DHCP itself (Pi-hole), changing the DHCP provider in Settings (or `PUT /api/providers/dhcp`) first asks that box whether its DHCP server is on (Pi-hole: `dhcp.active`), whatever the sync mode: switching to `dry-run` never turns Pi-hole DHCP off. While it is on, the change is refused with 409 "Pi-hole is still serving DHCP: run janus rollback first"; when the box cannot be reached the change is refused too (409 "cannot verify that Pi-hole stopped serving DHCP ..."). Roll back (or turn its DHCP off) first, so the LAN never has two DHCP servers, then switch. With Pi-hole DHCP off (before `cutover`, or after `rollback`) the switch goes through, also in `apply`. The worker also remembers which box holds DHCP (provider kind and URL, setting `dhcp.identity`): when it changes, including through env variables, Janus drops back to `dry-run` (a `sync.mode` event with actor `system`) until an admin switches to `apply` again.

`preflight`, `backup`, `cutover` and `rollback` are registered by the Pi-hole provider through its `cli` hook; usage is unchanged. `cutover` refuses when the DHCP role belongs to another provider. The same preflight is served at `GET /api/providers/pihole/preflight` (it replaces `/api/cutover`), and its informational `guest_rules` check does not block.

## Guest range on Pi-hole

Pi-hole FTL (seen on 6.9.1) answers HTTP 400 to every API write of `misc.dnsmasq_lines`, whatever the password, because that option can run programs. Janus tries once per range, then shows the exact line on `/guests` and in the `sync.failed` event, and stops sending it. Until the line is there, guests get internet but with an address of the quarantine range. To add it:

1. Read the current list: `docker exec pihole pihole-FTL --config misc.dnsmasq_lines`.
2. Write the **whole** list plus the line of Janus: `docker exec pihole pihole-FTL --config misc.dnsmasq_lines '["...", "dhcp-range=tag:guest,<start>,<end>,<lease>"]'`. The command replaces the array and restarts FTL (DNS and DHCP stop for a few seconds).
3. The next `reconcile` (5 minutes) finds the line and clears the warning. Guests with a lease keep their old address until it expires.

Change or remove the line the same way when the guest pool changes, and remove it before a `rollback`: `dnsmasq` serves DHCP on any `dhcp-range`.

## Metrics

The worker serves Prometheus metrics on `janus-worker:9108/metrics` (network `metrics_internal`):

| Metric | Type |
|---|---|
| `janus_devices{access,online}` | gauge |
| `janus_devices_pending` | gauge |
| `janus_devices_health{health}` | gauge (`ok`, `warning`, `critical`) |
| `janus_last_sweep_timestamp_seconds` | gauge |
| `janus_last_port_scan_timestamp_seconds` | gauge |
| `janus_provider_up{role}` (`dhcp`, `dns`), `janus_sentinel_up`, `janus_maintenance_active` | gauge |
| `janus_sync_mode_info{mode}` | gauge |
| `janus_events_total{type}` | counter |

`janus_pihole_up` was replaced by `janus_provider_up{role}`: update dashboards and alerts. `infra.down` / `infra.up` events now carry `service` = `dhcp` or `dns` (was `pihole`) plus a `provider` field.

## Backups

A `pg_dump` of the whole `janus` database is enough, but it must include **both** schemas: `public` (Janus data, Alembic) and `auth` (better-auth users, password hashes, sessions). A dump restricted with `-n public` loses every user. `janus backup` covers the Pi-hole side and Janus data; the job that backs up PostgreSQL must keep the `auth` schema. Keep at least one local admin (via `/setup` or `JANUS_ADMIN_USERNAME`/`JANUS_ADMIN_PASSWORD`) so a broken identity provider never locks you out.

## Upgrading to the provider/better-auth release

- **`JANUS_PIHOLE_URL` has no default any more.** Compose still passes it; outside compose set it (or save the URL in Settings). Migration `0008` moves the stored Pi-hole URL and written-MAC markers into the provider settings; migration `0009` adds the guest access value and columns.
- **Authentik callback.** better-auth serves it at `/api/auth/callback/authentik`, the path NextAuth used; verify the redirect URI in Authentik (Applications > Providers > janus) before deploying. After the first deploy check that "Sign in with Authentik" completes.
- **Database privileges.** better-auth creates its tables in a separate `auth` schema at start-up, so the `janus` database role needs `CREATE` on the database (`GRANT CREATE ON DATABASE janus TO janus;`) unless it owns it. Without it the start-up migration (`migrate-auth.mjs`) fails and nobody can sign in.
- **Sessions and the first admin.** Everybody signs in again once (new session store). The first start creates the `auth` schema and there is no user yet, so every page (`/login` included) leads to `/setup`. There you either create a local admin, or press "Sign in with Authentik" (shown next to the form for every configured OIDC provider): while no user exists, the first allowlisted OIDC account to sign in becomes admin (its source stays `oidc`). Alternatively set `JANUS_ADMIN_USERNAME`/`JANUS_ADMIN_PASSWORD` before the first start to create the local admin automatically. Later allowlisted Authentik users are created as plain users on their first OIDC login.
- **Secret key.** Stored secrets are encrypted with `JANUS_SECRET_KEY`, set in production since v0.3.0 (Infisical `/projects/janus`); values sealed earlier with `JANUS_INTERNAL_TOKEN` are re-encrypted at start by `reseal`. Changing `JANUS_SECRET_KEY` orphans the stored secrets: they read back as unset and must be re-entered. See [configuration.md](configuration.md#secret-key).
- **DNS probe target.** The sentinel probes the host of the DNS provider (the Pi-hole URL by default) instead of falling back to `127.0.0.1`; compose now passes the provider env (`JANUS_PIHOLE_*`, `JANUS_DHCP_PROVIDER`, `JANUS_DNS_PROVIDER`, `JANUS_UNIFI_*`, `JANUS_INTERNAL_TOKEN`, `JANUS_SECRET_KEY`) to `janus-sentinel` too. Without it the sentinel sees no DNS provider and the probe is off.
- **Metrics and events.** Rename `janus_pihole_up` in dashboards and alerts; `infra.*` events use `service` = `dhcp`/`dns`.
- **E-mail.** `JANUS_SMTP_HOST` has no default; compose passes `SMTP_HOST`, so make sure it is in `.env`. Use `JANUS_SMTP_SECURITY` (and the port) for STARTTLS.
- Compose no longer passes `AUTH_TRUST_HOST`; `AUTH_AUTHENTIK_*` and `JANUS_ALLOWED_EMAILS` are optional and read by the backend.

## Notifications

Events are written to the `events` table and dispatched every 15 s, through the channels configured in Settings > Integrations (Gotify and/or e-mail; with none ready the notification pages are hidden). Gotify is on by default only for problems. Defaults (editable per event in **Notifications**):

| Event | Default |
|---|---|
| `device.new` | Gotify priority 8 + e-mail, never muted |
| `ip.conflict`, `security.risky_service` | Gotify priority 8 + e-mail |
| `infra.down` | Gotify priority 8 + e-mail, muted during maintenance |
| `security.new_port` | Gotify priority 6 |
| `device.approved`, `device.blocked` | off (not a problem; enable in Notifications rules) |
| `infra.up` | e-mail only, muted during maintenance (Gotify off: a recovery is not a problem) |
| `device.offline` | Gotify priority 5, muted during maintenance |
| `device.private_mac` | Gotify priority 5 |
| `device.ip_mismatch` | e-mail only |
| `guest.added`, `guest.expired`, `guest.removed` | off (enable in Notifications rules) |

Quiet hours (and maintenance windows, for the muted types) defer non-urgent messages: they are sent when the window ends (offline and infrastructure alerts only if still true); Redis debouncing collapses bursts of the same alert.

## Tests

Backend (needs a reachable PostgreSQL database `janus_test`; the script reads `.env`):

    scripts/test.sh

Frontend:

    cd frontend && npm ci && npm test

`backend/tests/test_repo_hygiene.py` fails if a real MAC address is about to be committed: use the documentation ranges `00:00:5E:00:53:xx` / `02:00:5E:00:53:xx` in examples and fixtures.

## Upgrading to the redesign release (access hours, English and Italian)

- Migration `0011` adds `groups.access_hours`. Nothing changes on the network until an admin sets a schedule.
- **Rollback.** The commands are in [AGENTS.md](../AGENTS.md#deploy), "Deploy" step 5; no database restore is needed. The
  order matters:
  1. Remove the schedules from every group and from the guests and wait for the sync, in `apply` (with no schedule set,
     only check that the plan is empty). A previous version cannot read a guest line tagged LAN-only, and nobody would
     give those devices the Internet back.
  2. Stop the worker, then the other containers: a running worker would write on the provider during the downgrade, and
     the new code needs the column that the downgrade removes.
  3. `alembic downgrade 0010` with the new image, the only one that knows `0011`. Only the `api` command migrates at
     start, so a one-off container does not apply `0011` again; starting `janus` with the new image does.
  4. Start the previous image. It would stop on `0011` with "Can't locate revision identified by '0011'".

  The downgrade deletes the schedules, the `hours.*` rules and the language of email and Gotify; the `hours.*` events that
  remain are ignored.
- **Lease time.** A schedule applies when a device renews its lease, after half of it: up to 12 h with a 24 h lease,
  30 min with 1 h. Janus never changes the lease; shorten it in Pi-hole (`dhcp.leaseTime`) if this matters.
- The interface starts in English; the language of email and Gotify is in Settings → General.

### Frame rate of the network board on a phone

A headless browser has no real GPU, so measure on the phone: open `/map?view=board&fps`, drag the board for 5 seconds and
read the number in the corner. The target is 50 or more.
