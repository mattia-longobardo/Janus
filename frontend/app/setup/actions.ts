"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { MIN_PASSWORD, USERNAME_RE } from "@/app/setup/rules";
import { getAuth, getHasUsers } from "@/lib/auth/server";

/** Which field is wrong, or that the server failed: the form has the words. */
export type SetupState = { error: "username" | "password" | "confirm" | "server" | null };

/** Never hand better-auth or database internals to an unauthenticated visitor; the log keeps the detail. */
function serverError(e: unknown): SetupState {
  console.error("setup: creating the first admin failed", e);
  return { error: "server" };
}

export async function createFirstAdmin(_prev: SetupState, formData: FormData): Promise<SetupState> {
  let closed: boolean;
  try {
    closed = await getHasUsers();
  } catch (e) {
    return serverError(e);
  }
  if (closed) redirect("/login");

  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (!USERNAME_RE.test(username)) return { error: "username" };
  if (password.length < MIN_PASSWORD) return { error: "password" };
  if (password !== confirm) return { error: "confirm" };

  const auth = await getAuth();
  try {
    await auth.api.createUser({
      body: {
        email: `${username}@local.invalid`,
        password,
        name: username,
        role: "admin",
        data: { username, displayUsername: username, source: "local" },
      },
    });
    await auth.api.signInUsername({ body: { username, password }, headers: await headers() });
  } catch (e) {
    return serverError(e);
  }
  redirect("/");
}
