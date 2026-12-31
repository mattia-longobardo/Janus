"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

/**
 * Below 768 px every page uses its phone layout: same URL, same data, another component. A phone turned on its side
 * is wider than that but keeps it: the other layout is too tall for it, and changing component loses what was typed.
 */
export const PHONE_QUERY = "(max-width: 767px), (max-height: 500px) and (pointer: coarse)";

const HintContext = createContext(false);

/** `phone` is the server's guess from the User-Agent, only for the first paint; the viewport decides after hydration. */
export function LayoutProvider({ phone, children }: { phone: boolean; children: ReactNode }) {
  return <HintContext.Provider value={phone}>{children}</HintContext.Provider>;
}

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia?.(PHONE_QUERY);
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

export function usePhone(): boolean {
  const hint = useContext(HintContext);
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(PHONE_QUERY).matches ?? false, () => hint);
}
