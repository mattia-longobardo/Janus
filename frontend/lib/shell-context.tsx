"use client";

import { createContext, useContext } from "react";

import type { Counts } from "@/lib/types";

export interface ShellState {
  user: string;
  counts: Counts | undefined;
  /** Janus does not answer: pages keep their data and say so. */
  offline: boolean;
  /** Search over devices and pages (palette on desktop, full screen on the phone). */
  openSearch: () => void;
}

export const ShellContext = createContext<ShellState>({ user: "", counts: undefined, offline: false, openSearch: () => {} });

export const useShell = () => useContext(ShellContext);
