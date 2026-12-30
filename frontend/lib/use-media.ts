"use client";

import { useSyncExternalStore } from "react";

// A CSS media query as React state. The server (and jsdom without matchMedia) answers false: the desktop layout.
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : false),
    () => false,
  );
}

/** Phones: below 768 px tables become lists. */
export const useNarrow = () => useMedia("(max-width: 767px)");
