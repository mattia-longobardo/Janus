import "server-only";

import { cookies } from "next/headers";

import { asLang, LANG_COOKIE, type Lang } from "@/lib/i18n/core";

/** The language this browser chose (default English). */
export async function serverLang(): Promise<Lang> {
  return asLang((await cookies()).get(LANG_COOKIE)?.value);
}
