"use client";

import { GroupsDesktop } from "@/components/groups/desktop";
import { GroupsPhone } from "@/components/groups/phone";
import { useGroupsPage } from "@/components/groups/use-groups-page";
import { usePhone } from "@/lib/layout";

export default function GroupsPage() {
  const data = useGroupsPage();
  return usePhone() ? <GroupsPhone data={data} /> : <GroupsDesktop data={data} />;
}
