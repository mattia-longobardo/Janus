import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { ReadOnlyNotice } from "@/components/read-only-notice";
import { Shell } from "@/components/shell";
import { isAdmin } from "@/lib/auth/roles";
import { getAllowedSession } from "@/lib/auth/server";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getAllowedSession(await headers());
  if (!session) redirect("/login?error=AccessDenied");
  return (
    <Shell user={session.user.username ?? session.user.name ?? session.user.email}>
      {!isAdmin(session.user.role) && <ReadOnlyNotice />}
      {children}
    </Shell>
  );
}
