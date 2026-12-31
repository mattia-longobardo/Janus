import { request } from "@playwright/test";

/** Cuts or restores the database or the test identity provider of the running instance (e2e/faults.mjs). */
export async function fault(what: "db" | "idp", state: "off" | "on", port = process.env.E2E_FAULTS_PORT ?? "19000") {
  const ctx = await request.newContext();
  const res = await ctx.post(`http://127.0.0.1:${port}/${what}/${state}`);
  await ctx.dispose();
  if (!res.ok()) throw new Error(`faults: ${what} ${state} answered ${res.status()}`);
}
