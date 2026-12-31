# AGENTS.md — working on Janus

Guide for AI agents (and humans) changing this repository. Janus is a self-hosted control plane for a home LAN:
device inventory, DHCP reservations through network providers (Pi-hole v6, UniFi), quarantine and approval, guests,
local identification and port scans, notifications, better-auth sign-in. It never sits in the traffic path.

## Coding hygiene

Follow skill `coding-hygiene` and the "Coding hygiene" section of `/home/mattia/docker/AGENTS.md` (HARD rules, defaults, end-of-task checklist).

## Read first

1. [docs/features.md](docs/features.md): every feature with its rules, entry points, tests and invariants. **Read
   the section of each feature you will touch before writing code.**
2. [docs/design.md](docs/design.md): principles, end-to-end flows, data model, security model, extension points,
   design decisions.
3. [docs/architecture.md](docs/architecture.md), [docs/configuration.md](docs/configuration.md),
   [docs/operations.md](docs/operations.md): containers, variables, operations.
4. [docs/providers/adding-a-provider.md](docs/providers/adding-a-provider.md) before touching `backend/app/providers/`.

## Repository map

    backend/
      app/main.py            FastAPI app: routers, all protected by the internal token except /api/health
      app/api/               HTTP routes (one module per area)
      app/models.py          SQLAlchemy models; app/db.py engine and session
      app/config.py          env settings (JANUS_*)
      app/worker.py          periodic jobs + Prometheus metrics (app/metrics.py)
      app/sentinel/          packet capture, ARP sweep, observation recording
      app/intel/             identity facts, OUI, nmap scanner, DNS analysis
      app/enforcement/       provider-neutral reservation diff and sync
      app/providers/         network provider plugins (pihole/, unifi/, _template/) and their framework
      app/notify/            catalogue, policy, channels, dispatcher, rendering
      app/net/               MAC, hostnames, IP plan rules
      app/*.py               approval, guests, presence, health, netconfig, settings store, secretbox, import/export, CLI
      migrations/versions/   Alembic revisions 0001-0011 (hand-written)
      tests/                 pytest suite (fakes.py, fakes_provider.py, providers/, fixtures/, spikes/)
    frontend/
      app/                   Next.js App Router pages; app/api/[...path] proxies to FastAPI; app/api/auth better-auth
      components/            kit/ (shared parts), shell/ (menu, tab bar), board/ (3D), one folder per page (desktop + phone)
      lib/                   i18n/ (texts), API client, data hooks, auth (lib/auth/), proxy, formatting, map layout, ...
      providers/             frontend part of provider plugins (registry.ts, generic config form, pages)
      proxy.ts               Next.js middleware: session guard and /setup redirect
      scripts/migrate-auth.mjs  better-auth schema migration, run at container start
    docs/                    documentation, runbook, diagrams (docs/diagrams/*.json are the Archify sources)
    scripts/test.sh          backend test runner
    Dockerfile, entrypoint.sh, docker-compose.yml   one image, four roles (api, worker, sentinel, scanner)
    backend/requirements*.lock, .github/dependabot.yml  pinned (hashed) dependencies and update proposals

## Run, test, lint

All commands from the repository root unless stated. Never print or commit the values in `.env`.

| What | Command | Notes |
|---|---|---|
| Make targets | `make lint`, `make test`, `make ci`, `make deploy` (`make help`) | `make ci` (local, no GitHub Actions): install, lint, then the tests against a throwaway `pgvector/pgvector:pg18` on `localhost:5432` |
| Backend tests | `scripts/test.sh` | Python 3.12 via `uv`, `requirements-dev.lock`. Needs a PostgreSQL reachable at `localhost:5432` with a `janus_test` database for the `janus` role; the script reads `DB_JANUS_PASSWORD` from `.env`, or set `JANUS_TEST_DATABASE_URL`. The suite drops and recreates the `public` schema of that test database. Pass pytest args: `scripts/test.sh tests/test_enforcement.py -q`, `scripts/test.sh tests/providers` |
| Backend lint | `cd backend && uv run --no-project --python 3.12 --with-requirements requirements-dev.lock ruff check .` | ruff rules `E,F,I,B,UP`, line length 130 (`backend/pyproject.toml`); `--fix` sorts imports |
| Frontend install | `cd frontend && npm ci` | Node 26 |
| Frontend tests | `cd frontend && npm test` | vitest + Testing Library, jsdom |
| Frontend type check | `cd frontend && npx tsc --noEmit` | there is no ESLint config: the type check is the lint |
| Frontend build | `cd frontend && npm run build` | Next.js standalone output |
| End-to-end (Playwright) | `cd frontend && npm run build && JANUS_E2E_DATABASE_URL=... e2e/start-local.sh`, then `npm run e2e` | starts a throwaway app (API :18000, web :13000, no network provider) on a database it **wipes** (use `janus_test`), seeds it through the importer and the sentinel recorder; `e2e/faults.mjs` cuts its database and stops its test identity provider for real; 5 viewports (1440, 1280, 768, 390, 360) x 2 themes x 2 languages: overflow, 24 px targets and axe WCAG 2.2 AA on every page; `--project` runs one viewport |
| End-to-end, first run | `cd frontend && E2E_FIRST_RUN=1 JANUS_E2E_DATABASE_URL=... e2e/start-local.sh`, then `npm run e2e:first-run` | the same app without users (API :18010, web :13010), for `/setup`; needs a database of its own, also wiped |
| Compose check | `docker compose config -q` | only when `docker-compose.yml` changes |
| Image + deploy | `make deploy` = `flock -n /var/lock/deploy-janus.lock docker compose up -d --build --wait` | migrations run at start in the `janus` container; see [docs/operations.md](docs/operations.md) |

Before handing over, run backend tests, ruff, frontend tests and the type check; run the build when frontend code
changed. Report the real results.

Local development without Docker is possible but not scripted: FastAPI with `uvicorn app.main:app` (from
`backend/`, with `JANUS_DATABASE_URL` and `JANUS_INTERNAL_TOKEN`) and `npm run dev` in `frontend/` with
`BACKEND_URL`, the same `JANUS_INTERNAL_TOKEN`, `AUTH_SECRET`, `AUTH_URL` and `JANUS_DATABASE_URL`/`AUTH_DATABASE_URL`
(run `node scripts/migrate-auth.mjs` once). The sentinel needs raw sockets on the host network; prefer the tests.

## Module map

It chooses the tests of a change and of a release (`test-policy`): run the module of each changed file and the modules of
its "Used by". A file, with its `*.test.ts(x)`, is in one row or in "Critical or shared code". Add a file, module or dependency: update the map in
the same commit. Commands run from the repository root; the frontend ones (`npx`, `npm`) from `frontend/`.

### Backend

A change to an API answer also needs the `web/` modules of the row. Tests: `backend/tests/`, the files in the command.

| Changed files | Module | Command | Used by |
|---|---|---|---|
| `backend/app/{presence,export}.py`, `backend/app/api/{devices,conflicts}.py` | devices | `scripts/test.sh tests/test_api_devices.py tests/test_api_presence.py tests/test_presence.py tests/test_export.py` | approval, groups, guests, intel, overview, worker; web/devices, web/shell; e2e/flows |
| `backend/app/{schedules,access_hours}.py`, `backend/app/api/groups.py` | groups | `scripts/test.sh tests/test_api_groups.py tests/test_schedules.py tests/test_access_hours.py` | approval, devices, guests, enforcement, health, worker; web/groups, web/hours, web/ip-plan; e2e/flows |
| `backend/app/approval.py`, `backend/app/api/approval.py` | approval | `scripts/test.sh tests/test_approval.py tests/test_api_approval.py` | web/pending; e2e/flows |
| `backend/app/guests.py`, `backend/app/api/guests.py` | guests | `scripts/test.sh tests/test_guests.py tests/test_api_guests.py` | groups (hours of guests), overview, worker; web/guests; e2e/flows |
| `backend/app/enforcement/**`, `backend/app/api/sync.py` | enforcement | `scripts/test.sh tests/test_enforcement.py tests/test_api_sync.py` | approval, groups (hours), pihole (cutover), import, worker; web/settings; e2e/flows |
| `backend/app/providers/pihole/**`, `backend/tests/providers/pihole/**`, `backend/tests/spikes/**` | pihole | `scripts/test.sh tests/providers/pihole` | providers (contract tests), enforcement; web/pihole |
| `backend/app/providers/unifi/**`, `backend/tests/providers/unifi/**` | unifi | `scripts/test.sh tests/providers/unifi` | providers (contract tests), enforcement; web/unifi |
| `backend/app/providers/{_template/**,README.md}`, `backend/app/api/providers.py`, `backend/tests/providers/{__init__.py,fixture_pkg/**}` | providers | `scripts/test.sh tests/providers/test_contract.py tests/providers/test_registry.py tests/test_provider_config.py tests/test_api_providers.py` | web/providers, web/settings |
| `backend/app/intel/**`, `backend/app/api/intel.py` | intel | `scripts/test.sh tests/test_api_intel.py tests/test_dns_analysis.py tests/test_identity.py tests/test_nmap.py tests/test_oui.py tests/test_rules.py tests/test_scanner.py tests/test_scanning.py` | worker; web/devices; e2e/flows |
| `backend/app/sentinel/**`, `backend/app/dnscheck.py` | sentinel | `scripts/test.sh tests/test_observe.py tests/test_record.py tests/test_sentinel_main.py tests/test_dnscheck.py` | every e2e flow (`e2e/seed.py`) |
| `backend/app/notify/**`, `backend/app/api/notifications.py` | notify | `scripts/test.sh tests/test_dispatcher.py tests/test_notify_channels.py tests/test_notify_config.py tests/test_notify_policy.py tests/test_notify_render.py tests/test_api_notifications.py` | intel (scanner), overview, settings, worker; web/notifications, web/settings; e2e/features |
| `backend/app/event_types.py`, `backend/app/api/events.py`, `frontend/lib/event-types.generated.ts` | events | `scripts/test.sh tests/test_event_types.py tests/test_api_events.py` | every module that logs an event (through `events.py`); web/events, web/notifications; e2e/flows |
| `backend/app/maintenance.py`, `backend/app/api/maintenance.py` | maintenance | `scripts/test.sh tests/test_maintenance.py tests/test_api_maintenance.py` | devices (presence), intel (scanner), notify, worker; web/settings; e2e/flows |
| `backend/app/health.py` | health | `scripts/test.sh tests/test_health.py` | devices, guests, worker (metrics); web/overview, web/devices; e2e/flows |
| `backend/app/{worker,metrics}.py` | worker | `scripts/test.sh tests/test_worker.py tests/test_metrics.py` | — |
| `backend/app/api/settings.py` | settings | `scripts/test.sh tests/test_api_settings.py` | web/settings; e2e/flows |
| `backend/app/authconfig.py`, `backend/app/api/authconfig.py` | sign-in config | `scripts/test.sh tests/test_authconfig.py` | web/login, web/settings; e2e/auth, e2e/login-errors, e2e/first-run |
| `backend/app/features.py`, `backend/app/api/{features,counts,map,services,health}.py` | overview | `scripts/test.sh tests/test_api_features.py tests/test_api_counts.py tests/test_api_map.py tests/test_api_services.py` | web/shell, web/overview, web/map, web/devices; e2e/features |
| `backend/app/{importer,cli}.py` | import | `scripts/test.sh tests/test_importer.py tests/test_cli.py` | every e2e flow (`e2e/seed.py`) |

### Frontend

Tests sit next to the code; every change also needs `npx tsc --noEmit`.

| Changed files | Module | Command | Used by |
|---|---|---|---|
| `frontend/app/login/**`, `frontend/app/setup/**`, `frontend/components/{auth-frame,password-field}.tsx`, `frontend/styles/auth.css`, `frontend/lib/i18n/messages/auth.ts` | web/login | `npx vitest run app/login app/setup` | e2e/auth, e2e/login-errors, e2e/first-run, e2e/layouts |
| `frontend/app/(app)/{page,overview}.tsx`, `frontend/components/overview/**`, `frontend/styles/overview.css`, `frontend/lib/i18n/messages/overview.ts` | web/overview | `npx tsc --noEmit` (no unit tests) | e2e/board, e2e/layouts |
| `frontend/components/board/**` | web/board | `npx vitest run components/board` | web/overview, web/map; e2e/board, e2e/layouts |
| `frontend/app/(app)/map/**`, `frontend/components/map/**`, `frontend/lib/map-layout.ts`, `frontend/styles/map.css`, `frontend/lib/i18n/messages/map.ts` | web/map | `npx vitest run components/map lib/map-layout` | e2e/security (PNG export), e2e/layouts |
| `frontend/app/(app)/devices/**`, `frontend/components/devices/**`, `frontend/lib/{filter,dns-types}.ts`, `frontend/styles/devices.css`, `frontend/lib/i18n/messages/devices.ts` | web/devices | `npx vitest run "app/(app)/devices" components/devices lib/filter lib/dns-types` | web/guests, web/pending, web/shell (search); e2e/flows, e2e/features, e2e/layouts |
| `frontend/app/(app)/pending/**`, `frontend/components/pending/**`, `frontend/lib/i18n/messages/pending.ts` | web/pending | `npx vitest run components/pending` | web/devices; e2e/flows, e2e/layouts |
| `frontend/app/(app)/guests/**`, `frontend/components/guests/**`, `frontend/lib/guests.ts`, `frontend/lib/i18n/messages/guests.ts` | web/guests | `npx vitest run "app/(app)/guests" components/guests lib/guests` | web/pending; e2e/flows, e2e/layouts |
| `frontend/app/(app)/groups/**`, `frontend/components/groups/**`, `frontend/styles/groups.css`, `frontend/lib/i18n/messages/groups.ts` | web/groups | `npx vitest run "app/(app)/groups"` | e2e/flows, e2e/features, e2e/layouts |
| `frontend/components/{hours,hours-editor}.tsx`, `frontend/lib/{schedule,use-schedule}.ts`, `frontend/lib/i18n/messages/hours.ts` | web/hours | `npx vitest run lib/schedule` | web/groups, web/guests, web/devices, web/map, web/overview; e2e/flows |
| `frontend/app/(app)/ip-plan/**`, `frontend/components/ipplan/**`, `frontend/lib/{ipplan,ipplan-csv}.ts`, `frontend/lib/i18n/messages/ipplan.ts` | web/ip-plan | `npx vitest run lib/ipplan` | web/groups; e2e/flows, e2e/layouts |
| `frontend/app/(app)/events/**`, `frontend/components/events/**`, `frontend/lib/events.ts`, `frontend/lib/i18n/messages/events.ts` | web/events | `npx vitest run components/events lib/events` | web/devices, web/notifications, web/overview; e2e/flows, e2e/layouts |
| `frontend/app/(app)/notifications/**`, `frontend/components/notifications/**`, `frontend/lib/i18n/messages/notifications.ts` | web/notifications | `npx vitest run components/notifications` | e2e/layouts |
| `frontend/app/(app)/settings/**`, `frontend/components/settings/**`, `frontend/components/{settings-network.ts,sync-now.tsx}`, `frontend/lib/days.ts`, `frontend/styles/settings.css`, `frontend/lib/i18n/messages/settings.ts` | web/settings | `npx vitest run components/settings components/sync-now lib/days` | web/notifications, web/providers, web/pihole, web/unifi (shared form parts); e2e/flows, e2e/security, e2e/layouts |
| `frontend/app/(app)/{layout.tsx,more/**}`, `frontend/components/shell/**`, `frontend/lib/{nav,theme,shell-context,server-data}.{ts,tsx}`, `frontend/lib/i18n/messages/shell.ts` | web/shell | `npx vitest run lib/nav` | every signed-in page; every e2e flow |
| `frontend/providers/*`, `frontend/app/(app)/integrations/**`, `frontend/lib/provider-status.ts`, `frontend/lib/i18n/messages/network.ts` | web/providers | `npx vitest run providers/generic-config-form providers/provider-page-gate "app/(app)/integrations" lib/provider-status` | web/settings, web/pihole, web/unifi, web/shell; e2e/layouts |
| `frontend/providers/pihole/**` | web/pihole | `npx vitest run providers/pihole` | web/providers; e2e/layouts |
| `frontend/providers/unifi/**` | web/unifi | `npx vitest run providers/unifi` | web/providers; e2e/layouts |

### End-to-end flows

Start the instance first (see "Run, test, lint"). A flow also runs when its own file changes.

| Changed files | Module | Command | Used by |
|---|---|---|---|
| `frontend/e2e/tests/auth.spec.ts` | e2e/auth: sign-in, redirects, API boundary | `npm run e2e -- auth.spec` | — |
| `frontend/e2e/tests/login-errors.spec.ts` | e2e/login-errors: the errors of the login page, caused for real | `npm run e2e -- login-errors` | — |
| `frontend/e2e/tests/flows.spec.ts` | e2e/flows: approve, edit, groups, hours, guests, settings | `npm run e2e -- flows` | — |
| `frontend/e2e/tests/features.spec.ts` | e2e/features: counts, notices, presence | `npm run e2e -- features` | — |
| `frontend/e2e/tests/navigation.spec.ts` | e2e/navigation: menu, skip link, language | `npm run e2e -- navigation` | — |
| `frontend/e2e/tests/board.spec.ts` | e2e/board: 3D board, fallbacks, contrast on glass | `npm run e2e -- board` | — |
| `frontend/e2e/tests/security.spec.ts` | e2e/security: read-only user, rate limit, CSP | `npm run e2e -- security` | — |
| `frontend/e2e/tests/layouts.spec.ts` | e2e/layouts: every route x width x theme x language | `npm run e2e -- layouts` (one route: `-g " devices$"`) | — |
| `frontend/e2e/first-run/**`, `frontend/playwright.first-run.config.ts` | e2e/first-run: `/setup`, on an instance without users | `npm run e2e:first-run` | — |

### Documentation

| Changed files | Module | Command | Used by |
|---|---|---|---|
| `docs/**`, `README.md`, `AGENTS.md`, `.env.example`, `.gitignore`, `.github/**`, `frontend/public/robots.txt` | docs | `scripts/test.sh tests/test_repo_hygiene.py` | — |

## Critical or shared code

A file in this list starts the full suite (backend, vitest, build, end-to-end):

- Data: `backend/migrations/**`, `backend/alembic.ini`, `backend/app/{models,db}.py`, `frontend/scripts/migrate-auth.mjs`
- Auth and API boundary: `backend/app/security.py`, `backend/app/api/{internal,roles}.py`, `frontend/lib/auth/**`, `frontend/lib/{auth-actions,proxy,backend,csp}.ts`, `frontend/proxy.ts`, `frontend/app/api/**`, `frontend/next.config.ts`
- Secrets and settings: `backend/app/{secretbox,settingsstore,config,netconfig,general}.py`
- What Janus writes on the network: `backend/app/syncmode.py`, `backend/app/providers/{__init__,base,config,registry,runtime}.py`
- Shared backend code: `backend/app/{__init__,main,events}.py`, `backend/app/api/__init__.py`, `backend/app/net/**`
- Shared frontend code: `frontend/components/kit/**`, `frontend/components/{icons,device-row,link-filter,message}.tsx`, `frontend/app/{layout,error,not-found}.tsx`, `frontend/app/{globals.css,icon.svg,fonts/**}`, `frontend/styles/{tokens,base,app,desktop,phone,shared}.css`, `frontend/lib/i18n/{core.ts,index.tsx,server.ts,messages.test.ts}`, `frontend/lib/i18n/messages/{index,common,backend}.ts`, `frontend/lib/{api,backend-text,can-edit,colors,device-actions,devices,features,format,issues,layout,look,settings-context,status,types,use-format,use-now,use-resource,user-agent,vars}.{ts,tsx}`
- Dependencies: `backend/requirements*`, `backend/pyproject.toml`, `frontend/{package,package-lock,tsconfig}.json`
- Build and run: `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `entrypoint.sh`, `Makefile`, `scripts/test.sh`
- Their tests: `backend/tests/test_{models,migrations,security,secretbox,settingsstore,netconfig,syncmode,ipplan,mac_names,no_network,repo_hygiene}.py`
- Shared test code: `backend/tests/{conftest,fakes,fakes_provider}.py`, `backend/tests/fixtures/**`, `frontend/vitest.{config,setup}.ts`, `frontend/lib/test-data.ts`, `frontend/playwright.config.ts`, `frontend/e2e/*`

## Deploy

Follow `deploy-policy` "Deploy" from a clean checkout of `main`.

1. Rollback point: `docker tag janus:latest janus:rollback-<running SHA>`.
2. `make deploy` (lock `/var/lock/deploy-janus.lock`, waits for the four health checks).
3. Health check: `docker compose ps` all `healthy`; in `janus`, `curl -fsS 127.0.0.1:8000/api/health`,
   `curl -fsS 127.0.0.1:3000/api/healthz`, `/login` answers 200 on `127.0.0.1:3000` and through Traefik; a
   DB-backed call (`/api/devices` with the `X-Janus-Internal-Token` header) answers 200.
4. Tag `vX.Y.Z` on the deployed SHA (`deploy-policy` "Tags and versions").
5. Rollback: `docker tag janus:rollback-<SHA> janus:latest && docker compose up -d --no-build --wait`.
   If the release added an Alembic revision, downgrade first: the previous image stops at start on a revision it does not
   know. From `0011` (access hours) to an image at `0010`, in this order (reasons in
   [docs/operations.md](docs/operations.md#upgrading-to-the-redesign-release-access-hours-english-and-italian)):

       # a. In Janus, sync mode `apply`: remove the access hours from every group and from the guests, wait for the sync
       #    (about 1 min). Go on only when "to_add", "to_remove" and "failed" are empty:
       docker exec janus python -m app.cli sync
       # b. Stop the worker first, then the other containers: the new code does not work on 0010
       docker compose stop janus-worker && docker compose stop
       # c. Downgrade with the new image, still janus:latest. A command other than `api` skips the start-up migrations
       docker compose run --rm --no-deps janus alembic downgrade 0010
       docker compose run --rm --no-deps janus alembic current   # 0010
       # d. Previous image. Do not start `janus` before this line: the new image would apply 0011 again
       docker tag janus:rollback-<SHA> janus:latest && docker compose up -d --no-build --wait

   Then repeat the health check of step 3.

## Conventions

### Backend (Python 3.12, FastAPI, SQLAlchemy 2, pydantic v2)

- Modules are small and named after the domain (`guests.py`, `approval.py`); HTTP lives in `app/api/<area>.py`,
  rules in plain functions that take a `Session` and are tested without HTTP.
- Errors: `HTTPException` with one readable sentence; `422` invalid input, `409` conflict or unsupported by the
  provider, `404` unknown resource or feature off, `502` provider unreachable, `503` not configured. Use
  `api/conflicts.py::commit_or_409` where a unique constraint can race.
- Record every user-visible change with `events.record_event` (payload without secrets). New notifiable events
  follow "Add a notification" below.
- Provider calls raise `ProviderError` (`status=4xx` for a one-off refusal, anything else marks the role down). Core
  code asks `providers.runtime` for a capability; it never imports `app.providers.<kind>`.
- Editable settings use `settingsstore.OverlayStore` (env default + stored override, secrets sealed by
  `secretbox`); network fields go through `netconfig.validate`.
- MACs only through `net/mac.normalize_mac`; hostnames only through `net/names.hostname_for`; addresses only
  through `net/ipplan.check_assignment` / `next_free`.
- Jobs are `*_once(session_factory, ...)` functions, committed by the job, easy to call from tests with fakes.
- Comments explain *why* (a rule, a provider quirk), not what the next line does. Keep the existing density.

### Frontend (Next.js 16 App Router, React 19, plain CSS, better-auth)

- Next.js 16 differs from older versions: read the relevant guide in `frontend/node_modules/next/dist/docs/` before
  using an API you are not sure about (middleware is `proxy.ts`, route params are promises).
- Pages under `app/(app)/` are client components that load data with `lib/use-resource.ts` and write with
  `lib/api.ts` (`api.get/post/put/patch/del`); every successful write fires `janus:changed` so open resources reload.
- Every page has a desktop and a phone component over the same hooks (`usePhone()`); a new function goes in both.
- Use the parts in `components/kit/` (`Btn`, `TextField`, `Card`, `Sheet`, `useDialogs`, ...) and the tokens of
  `styles/tokens.css`; no new colours except group colours (`colorProps`). A button that changes data has `write`.
- No `style={{…}}`: the CSP refuses `style` attributes. Use a class, or `vars({...})` for a run-time value.
- Icons are drawn in `components/icons.tsx`; no icon library, no CDN.
- Gate optional UI on `useFeatures()` (`hasCapability`, `lanOnlyAllowed`, `features.guests`, `features.notify`),
  never on provider names or env variables.
- Types of API payloads live in `lib/types.ts`; keep them in step with the backend models.
- Tests sit next to the code as `*.test.ts(x)` and mock `fetch` / `authClient`; use `lib/test-data.ts` builders.

### Both

- Documentation, code and comments in English, plain and short.
- UI text in English **and Italian**: a key in `frontend/lib/i18n/messages/<area>.ts` with both texts, read with
  `t("area.name")`; plurals are a pair chosen by `n`. Never write visible text in a component:
  `lib/i18n/messages.test.ts` fails. API sentences stay English; add new ones to `messages/backend.ts`. Email and
  Gotify texts live in `backend/app/notify/texts.py`, also in both languages.
- Examples, fixtures and tests use only documentation MACs `00:00:5E:00:53:xx` / `02:00:5E:00:53:xx` and
  documentation-friendly IPs; `tests/test_repo_hygiene.py` fails on anything else.
- Tests never reach the network: use the fakes in `backend/tests/fakes.py` / `fakes_provider.py`, `respx`, or a
  loopback address (the `_no_network` fixture blocks everything else).

## Database migrations

- Models in `backend/app/models.py`; one hand-written Alembic revision per change in
  `backend/migrations/versions/`, named `00NN_<what>.py` with `revision = "00NN"` and `down_revision` the previous
  one; implement `downgrade()` too.
- Data migrations are allowed in the same revision (see `0008_provider_settings.py`, `0009_guests.py`); new event
  types in `notify/catalog.py` need their `notification_rules` rows seeded there.
- `tests/test_migrations.py` checks that the migrated schema matches the models and that seeds match
  `notify/store.default_rule_rows()`: run it after every model or migration change.
- Migrations run automatically when the `janus` container starts (`alembic upgrade head`). Never edit a revision
  that has been deployed; add a new one. The better-auth schema `auth` is migrated by `scripts/migrate-auth.mjs`
  (keep its options identical to `lib/auth/server.ts`).

## Do not break: checklist before and after a change

Before:

- [ ] Read the sections of [docs/features.md](docs/features.md) for every feature the change touches, including
      their **Invariants** and **Open questions**.
- [ ] Find the tests listed there and run them once to know the baseline.

While changing:

- [ ] Keep the safety rules of the sync engine: unmanaged entries never removed, no duplicate IP/MAC written,
      nothing written in `dry-run`, a new DHCP box always back to `dry-run` (F7).
- [ ] Keep the live "is it still serving DHCP?" check before switching providers (F8).
- [ ] Never degrade an unsupported policy silently; refuse with `409` (F6).
- [ ] Secrets stay sealed at rest, booleans in responses, out of events and logs (F21).
- [ ] Password sign-in must keep working without the backend or an IdP (F27); the browser must never reach
      `/api/internal/*` (F28).
- [ ] New routers are mounted with `dependencies=protected` in `main.py`.

After:

- [ ] Add or update tests for the changed behaviour (backend and/or frontend).
- [ ] Update the feature's section in [docs/features.md](docs/features.md) (behaviour, entry points, tests,
      invariants) and the traceability appendix when files are added or moved; update
      [docs/configuration.md](docs/configuration.md) for new variables and settings, [docs/operations.md](docs/operations.md)
      for new commands or metrics, [docs/design.md](docs/design.md) for a new decision.
- [ ] Run the commands of "Run, test, lint" and report the results.

## How to

### Add a feature

1. Write its section in `docs/features.md` first (purpose, rules, entry points, data, invariants).
2. Model + migration if it stores data; domain function(s) with a `Session`; route in `app/api/<area>.py`, included
   in `main.py` with the protected dependencies.
3. If it is optional, add an entry to `features.py::FEATURE_PROVIDERS` and gate the nav item in `lib/nav.ts` or the
   section in `components/settings/`.
4. Page in `frontend/app/(app)/...`, its desktop and phone parts in `components/<page>/`, types in `lib/types.ts`.
5. Tests on both sides; update the docs listed in the checklist.

### Add a network provider

Follow [docs/providers/adding-a-provider.md](docs/providers/adding-a-provider.md): copy
`backend/app/providers/_template/` to `backend/app/providers/<kind>/`, fill `SPEC`, implement the protocol of every
declared capability, add env fields to `app/config.py` and pass them in `docker-compose.yml` to `janus`,
`janus-worker` and `janus-sentinel`, test with respx; `scripts/test.sh tests/providers` runs the contract tests on it.
Frontend pages are optional (`frontend/providers/<kind>/index.ts` + one line in `providers/registry.ts`). Add a
feature section to `docs/features.md` like F9/F10.

### Add a notification

1. Add the type to `backend/app/event_types.py`, regenerate `frontend/lib/event-types.generated.ts`
   (`cd backend && python -m app.event_types > ../frontend/lib/event-types.generated.ts`), then
   `record_event(db, "<area>.<what>", mac, payload)` where it happens (no secrets in the payload).
2. `EventSpec` in `backend/app/notify/catalog.py` (label, priority, `always`, `maintenance_muted`, default channels).
3. A branch in `backend/app/notify/render.py` (title, body, link; both languages in `texts.py`) with a test in `tests/test_notify_render.py`.
4. A new migration seeding its two `notification_rules` rows (email, gotify) with the catalogue defaults.
5. A name and a sentence in `frontend/lib/i18n/messages/events.ts`, used by `lib/events.ts` (`describeEvent`).
6. Update the defaults table in `docs/operations.md#notifications` and F16/F17 in `docs/features.md`.

### Update Python dependencies

`requirements.txt` / `requirements-dev.txt` hold the ranges; the image installs `requirements.lock` with
`pip install --require-hashes`, tests and lint use `requirements-dev.lock`. After changing a range (or to take
updates), from `backend/`:

    uv pip compile requirements.txt --generate-hashes --python-version 3.12 --universal -o requirements.lock
    uv pip compile requirements-dev.txt --generate-hashes --python-version 3.12 --universal -o requirements-dev.lock

Base images in the `Dockerfile` are pinned by `@sha256:` digest (`docker buildx imagetools inspect <tag>` gives the
current one); `.github/dependabot.yml` proposes updates for pip, npm, Docker and GitHub Actions.

### Add a setting

- Network-related: a field in `netconfig.NetConfig` with its validation in `validate`, the env default in
  `config.py`, `NetworkPatch` in `api/settings.py`, `NetworkField`/`AppSettings` in `lib/types.ts`, the input in
  `components/settings/network.tsx`; add it to `RESTART_FIELDS` if the sentinel binds it at start-up.
- A group of options with env defaults (like a channel): an `OverlayStore` with `StoreField`s (validators,
  `secret=True` for secrets), routes `GET/PUT`, a settings card with `SecretField` for secrets.
- Document it in [docs/configuration.md](docs/configuration.md) (variable and Settings sections).

## Git

- Commits, branches, PRs and deploys follow the `git-policy` skill. Never commit `.env`, `janus/` (runtime data and backups) or real MACs.
