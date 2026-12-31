import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { Shell } from "@/components/shell";
import { isAdmin } from "@/lib/auth/roles";
import { currentSession, serverGet } from "@/lib/server-data";
import type { AppSettings, Features } from "@/lib/types";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await currentSession();
  if (!session) redirect("/login?error=AccessDenied");
  const { user } = session;
  const caller = { id: user.id, role: user.role };
  const [settings, features] = await Promise.all([serverGet<AppSettings>("/settings", caller), serverGet<Features>("/features", caller)]);
  return (
    <Shell user={user.username ?? user.name ?? user.email} canEdit={isAdmin(user.role)} settings={settings} features={features}>
      {children}
    </Shell>
  );
}
