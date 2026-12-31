"use client";

import { createContext, useContext, type ReactNode } from "react";

/** False for an account without the admin role: the API refuses its changes, so the controls are disabled. */
const CanEditContext = createContext(true);

export function CanEditProvider({ value, children }: { value: boolean; children: ReactNode }) {
  return <CanEditContext.Provider value={value}>{children}</CanEditContext.Provider>;
}

export function useCanEdit(): boolean {
  return useContext(CanEditContext);
}
