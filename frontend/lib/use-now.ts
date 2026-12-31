"use client";

import { useEffect, useState } from "react";

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Seconds until the next ARP sweep (0: it is running), or null when it is not known. */
export function nextScanIn(lastSweepAt: string | null, intervalS: number, now: number): number | null {
  if (!lastSweepAt || intervalS <= 0) return null;
  return Math.max(0, Math.round((Date.parse(lastSweepAt) + intervalS * 1000 - now) / 1000));
}
