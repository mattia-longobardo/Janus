import { request, type FullConfig } from "@playwright/test";

export const ADMIN = { username: process.env.E2E_ADMIN_USER ?? "e2eadmin", password: process.env.E2E_ADMIN_PASSWORD ?? "e2e-Password-1" };

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL as string;
  const ctx = await request.newContext({ baseURL });
  let res = await ctx.post("/api/auth/sign-in/username", { data: ADMIN, headers: { origin: baseURL } });
  for (let i = 0; i < 3 && res.status() === 429; i++) {
    await new Promise((r) => setTimeout(r, 11_000)); // better-auth sign-in window
    res = await ctx.post("/api/auth/sign-in/username", { data: ADMIN, headers: { origin: baseURL } });
  }
  if (!res.ok()) throw new Error(`admin sign-in failed: ${res.status()} ${await res.text()}`);
  await ctx.storageState({ path: "e2e/.auth/admin.json" });
  await ctx.dispose();
}
