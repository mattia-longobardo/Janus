"use client";

import type { ReactNode } from "react";

import { AuthFrame } from "@/components/auth-frame";
import { useT } from "@/lib/i18n";

export function LoginFrame({ children }: { children: ReactNode }) {
  const t = useT();
  return <AuthFrame title={t("auth.signIn")}>{children}</AuthFrame>;
}
