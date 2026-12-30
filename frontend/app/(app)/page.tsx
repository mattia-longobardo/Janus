import { Overview } from "@/app/(app)/overview";
import { currentSession, serverGet } from "@/lib/server-data";
import type { Device, Group } from "@/lib/types";

// The device list is read on the server so Overview paints with its tables (LCP, no layout shift); the client
// keeps refreshing it every 15 s.
export default async function OverviewPage() {
  const session = await currentSession();
  if (!session) return <Overview />;
  const caller = { id: session.user.id, role: session.user.role };
  const [devices, groups] = await Promise.all([serverGet<Device[]>("/devices", caller), serverGet<Group[]>("/groups", caller)]);
  return <Overview initialDevices={devices} initialGroups={groups} />;
}
