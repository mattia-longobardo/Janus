import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { ReadOnlyNotice } from "@/components/read-only-notice";
import { Shell } from "@/components/shell";
import { isAdmin } from "@/lib/auth/roles";
import { currentSession, serverGet } from "@/lib/server-data";
import type { AppSettings, Features } from "@/lib/types";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await currentSession();
  if (!session) redirect("/login?error=AccessDenied");
  const caller = { id: session.user.id, role: session.user.role };
  const [settings, features] = await Promise.all([
    serverGet<AppSettings>("/settings", caller),
    serverGet<Features>("/features", caller),
  ]);
  return (
    <Shell user={session.user.username ?? session.user.name ?? session.user.email} settings={settings} features={features}>
      {!isAdmin(session.user.role) && <ReadOnlyNotice />}
      {children}
    </Shell>
  );
}
