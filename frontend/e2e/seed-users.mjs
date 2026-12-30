// Creates the read-only e2e account (role "user") next to the admin made by scripts/migrate-auth.mjs.
// Run from frontend/ after migrate-auth (start-local.sh does it). Same schema options as migrate-auth.
import { betterAuth } from "better-auth";
import { admin, username } from "better-auth/plugins";
import pg from "pg";

const url = process.env.JANUS_DATABASE_URL.replace(/^postgresql\+\w+:/, "postgresql:");
const pool = new pg.Pool({ connectionString: url, options: "-c search_path=auth" });
const auth = betterAuth({
  database: pool,
  secret: process.env.AUTH_SECRET,
  baseURL: process.env.AUTH_URL,
  emailAndPassword: { enabled: true },
  user: { additionalFields: { source: { type: "string", defaultValue: "oidc", input: false } } },
  plugins: [username(), admin({ defaultRole: "user" })],
});
const name = process.env.E2E_VIEWER_USER ?? "e2eviewer";
const password = process.env.E2E_VIEWER_PASSWORD ?? "e2e-Viewer-Pass-1";
await auth.api.createUser({ body: { email: `${name}@local.invalid`, password, name, role: "user", data: { username: name, source: "local" } } });
console.log(`seed-users: created read-only user "${name}"`);
await pool.end();
