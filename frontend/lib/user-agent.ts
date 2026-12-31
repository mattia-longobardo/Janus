/** Server-side guess for the first paint; the viewport decides after hydration (lib/layout.tsx). */
export function looksLikePhone(userAgent: string | null): boolean {
  return /iPhone|Android.+Mobile|Mobile.+Firefox/i.test(userAgent ?? "");
}
