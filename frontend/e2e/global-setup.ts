import { request, type FullConfig } from "@playwright/test";

export const ADMIN = { username: process.env.E2E_ADMIN_USER ?? "e2eadmin", password: process.env.E2E_ADMIN_PASSWORD ?? "e2e-Password-1" };
// Read-only account (role "user") created by e2e/seed-users.mjs.
export const VIEWER = { username: process.env.E2E_VIEWER_USER ?? "e2eviewer", password: process.env.E2E_VIEWER_PASSWORD ?? "e2e-Viewer-Pass-1" };
export const VIEWER_STATE = "e2e/.auth/viewer.json";

async function signIn(baseURL: string, who: { username: string; password: string }, path: string) {
  const ctx = await request.newContext({ baseURL });
  let res = await ctx.post("/api/auth/sign-in/username", { data: who, headers: { origin: baseURL } });
  for (let i = 0; i < 3 && res.status() === 429; i++) {
    await new Promise((r) => setTimeout(r, 11_000)); // better-auth sign-in window
    res = await ctx.post("/api/auth/sign-in/username", { data: who, headers: { origin: baseURL } });
  }
  if (!res.ok()) throw new Error(`${who.username} sign-in failed: ${res.status()} ${await res.text()}`);
  await ctx.storageState({ path });
  await ctx.dispose();
}

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL as string;
  await signIn(baseURL, ADMIN, "e2e/.auth/admin.json");
  await signIn(baseURL, VIEWER, VIEWER_STATE);
}
