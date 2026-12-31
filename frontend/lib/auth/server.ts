import "server-only";

import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin, genericOAuth, username } from "better-auth/plugins";
import { Pool } from "pg";

import { authDatabaseUrl, fetchAuthConfig, type AuthConfig, type AuthProvider } from "@/lib/auth/config";
import { probeDiscovery } from "@/lib/auth/discovery";
import { isUserAllowed, newUserData } from "@/lib/auth/gate";
import { trustedProxies } from "@/lib/auth/ip";
import { adminLossTarget, canRemoveOrDemote, LAST_ADMIN_MESSAGE } from "@/lib/auth/last-admin";

// Keep the schema-affecting options (additional fields, username/admin
// plugins) in sync with scripts/migrate-auth.mjs, which creates the tables.
const pool = new Pool({ connectionString: authDatabaseUrl(), options: "-c search_path=auth" });
// An idle connection that breaks (database restart) is replaced by the pool; without a listener it is an uncaught exception.
pool.on("error", (err) => console.warn(`auth: idle database connection lost: ${err.message}`));

const RETRY_MS = 15_000;

// Server-side twin of the Settings UI rule: the last admin can be neither
// deleted, banned nor demoted, whatever client calls the admin endpoints.
async function refuseLastAdminLoss(path: string, body: unknown) {
  const userId = adminLossTarget(path, body);
  if (!userId) return;
  const { rows } = await pool.query<{ id: string; role: string | null; banned: boolean | null; banExpires: Date | null }>(
    `SELECT id, role, banned, "banExpires" FROM auth."user" WHERE id = $1 OR role LIKE '%admin%'`,
    [userId],
  );
  const target = rows.find((u) => u.id === userId);
  // An unknown id is left to the endpoint, which answers 404.
  if (target && !canRemoveOrDemote(target, rows)) throw new APIError("BAD_REQUEST", { message: LAST_ADMIN_MESSAGE });
}

/**
 * better-auth keeps the discovery document it read at start, so it would send the browser to an identity provider that
 * stopped answering since: ask again before leaving Janus, and let the login page say that it is down.
 */
async function refuseSilentProvider(path: string, body: unknown, providers: AuthProvider[]) {
  if (path !== "/sign-in/social") return;
  const provider = providers.find((p) => p.id === (body as { provider?: unknown } | undefined)?.provider);
  const reason = provider && (await probeDiscovery(provider.discovery_url));
  if (!reason) return;
  console.warn(`auth: OIDC provider "${provider.id}" does not answer at sign-in: ${reason}`);
  throw new APIError("SERVICE_UNAVAILABLE", { message: "the identity provider does not answer" });
}

function build(cfg: AuthConfig, providers: AuthProvider[]) {
  return betterAuth({
    database: pool,
    secret: process.env.AUTH_SECRET,
    baseURL: process.env.AUTH_URL,
    session: { expiresIn: 12 * 60 * 60, updateAge: 60 * 60 },
    emailAndPassword: { enabled: true, disableSignUp: true },
    // An IdP account must never be attached to an existing (e.g. local) user.
    account: { accountLinking: { enabled: false } },
    user: { additionalFields: { source: { type: "string", defaultValue: "oidc", input: false } } },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        await refuseLastAdminLoss(ctx.path, ctx.body);
        await refuseSilentProvider(ctx.path, ctx.body, providers);
      }),
    },
    // Per-client rate-limit buckets behind cloudflared and Traefik (lib/auth/ip.ts).
    advanced: { ipAddress: { trustedProxies: trustedProxies() } },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            // OIDC sign-ins create a user only when the e-mail is allowlisted; the first one becomes admin.
            const oidc = user.source !== "local";
            const noUsersYet = oidc && isUserAllowed(user, cfg.allowed_emails) && !(await getHasUsers());
            return newUserData(user, cfg.allowed_emails, noUsersYet);
          },
        },
      },
    },
    plugins: [
      username(),
      admin({ defaultRole: "user" }),
      genericOAuth({
        config: providers.map((p) => ({
          providerId: p.id,
          name: p.name,
          discoveryUrl: p.discovery_url,
          clientId: p.client_id,
          clientSecret: p.client_secret,
          scopes: p.scopes,
        })),
      }),
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof build>;
export type Session = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>;

// Providers whose discovery did not answer, per config version. better-auth
// fetches discovery without a timeout while it initialises, so a hanging IdP
// would stall every auth request (password sign-in included): such providers
// are left out and re-probed in the background every RETRY_MS.
type Probe = { version: string; failed: Set<string>; checkedAt: number; retrying: boolean };
let probe: Probe | null = null;
let cached: { key: string; auth: Auth } | null = null;

async function probeProviders(providers: AuthProvider[], known: Set<string>): Promise<Set<string>> {
  const results = await Promise.all(providers.map(async (p) => [p, await probeDiscovery(p.discovery_url)] as const));
  const failed = new Set<string>();
  for (const [p, reason] of results) {
    if (reason === null) {
      if (known.has(p.id)) console.info(`auth: OIDC provider "${p.id}" is reachable again`);
      continue;
    }
    failed.add(p.id);
    if (!known.has(p.id)) console.warn(`auth: OIDC provider "${p.id}" left out, discovery failed: ${reason}`);
  }
  return failed;
}

async function failedProviders(cfg: AuthConfig): Promise<Set<string>> {
  if (!probe || probe.version !== cfg.version) {
    const failed = await probeProviders(cfg.providers, new Set());
    probe = { version: cfg.version, failed, checkedAt: Date.now(), retrying: false };
  } else if (probe.failed.size && !probe.retrying && Date.now() - probe.checkedAt >= RETRY_MS) {
    const current = probe;
    current.retrying = true;
    void probeProviders(cfg.providers.filter((p) => current.failed.has(p.id)), current.failed).then((failed) => {
      if (probe === current) probe = { version: current.version, failed, checkedAt: Date.now(), retrying: false };
    });
  }
  return probe.failed;
}

/** The better-auth instance for the current sign-in configuration and reachable providers. */
export async function getAuth(): Promise<Auth> {
  const cfg = await fetchAuthConfig();
  const failed = await failedProviders(cfg);
  const key = `${cfg.version}|${[...failed].sort().join(",")}`;
  if (!cached || cached.key !== key) {
    cached = { key, auth: build(cfg, cfg.providers.filter((p) => !failed.has(p.id))) };
  }
  return cached.auth;
}

export type OfferedProviders = { providers: { id: string; name: string }[]; unreachable: string[] };

/**
 * The providers the login and setup pages show. `providers`: enabled, with a secret, and whose discovery answered the
 * last probe. `unreachable`: only the names of the others, so the page can say why a button is missing (it comes back
 * within 15 s of the IdP answering again). Password sign-in never depends on this (bug #10, F27).
 */
export async function offeredProviders(): Promise<OfferedProviders> {
  const cfg = await fetchAuthConfig();
  const failed = await failedProviders(cfg);
  return {
    providers: cfg.providers.filter((p) => !failed.has(p.id)).map(({ id, name }) => ({ id, name })),
    unreachable: cfg.providers.filter((p) => failed.has(p.id)).map((p) => p.name),
  };
}

export async function getSession(headers: Headers): Promise<Session | null> {
  const auth = await getAuth();
  return auth.api.getSession({ headers });
}

/** The session, but only while its user may still use Janus (allowlist re-checked on every call). */
export async function getAllowedSession(headers: Headers): Promise<Session | null> {
  const [session, cfg] = await Promise.all([getSession(headers), fetchAuthConfig()]);
  if (!session) return null;
  return isUserAllowed(session.user, cfg.allowed_emails) ? session : null;
}

const HAS_USERS_TTL_MS = 10_000;
let hasUsersSince: number | null = null;

/** Whether any user exists yet; once true it is cached for 10 s (it can only turn true -> false by wiping the DB). */
export async function getHasUsers(): Promise<boolean> {
  if (hasUsersSince !== null && Date.now() - hasUsersSince < HAS_USERS_TTL_MS) return true;
  const { rows } = await pool.query<{ exists: boolean }>('SELECT EXISTS (SELECT 1 FROM auth."user") AS "exists"');
  const exists = rows[0]?.exists === true;
  hasUsersSince = exists ? Date.now() : null;
  return exists;
}
