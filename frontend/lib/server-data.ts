import "server-only";

import { headers } from "next/headers";
import { cache } from "react";

import { getAllowedSession } from "@/lib/auth/server";
import { BACKEND_URL, backendHeaders, type Caller } from "@/lib/backend";

/** The signed-in, allowed session of this request; layout and page share one lookup. */
export const currentSession = cache(async () => getAllowedSession(await headers()));

/**
 * First data for a client page, read on the server so the page paints with content (no empty table that later
 * grows and pushes the layout). Any failure returns undefined: the client then loads it as before.
 */
export async function serverGet<T>(path: string, caller: Caller): Promise<T | undefined> {
  try {
    const response = await fetch(`${BACKEND_URL}/api${path}`, {
      headers: backendHeaders(undefined, caller),
      cache: "no-store",
      signal: AbortSignal.timeout(3_000),
    });
    return response.ok ? ((await response.json()) as T) : undefined;
  } catch {
    return undefined;
  }
}
