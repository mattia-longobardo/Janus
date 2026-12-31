"use client";

import { useBoard } from "@/components/board/use-board";
import { DesktopOverview } from "@/components/overview/desktop";
import { PhoneOverview } from "@/components/overview/phone";
import { useFeatures } from "@/lib/features";
import { usePhone } from "@/lib/layout";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import type { Device, Group } from "@/lib/types";

export function Overview({ initialDevices, initialGroups }: { initialDevices?: Device[]; initialGroups?: Group[] }) {
  const phone = usePhone();
  const { settings } = useSettings();
  const { features } = useFeatures();
  const data = useBoard({ devices: initialDevices, groups: initialGroups });
  // "No Internet until you approve it" is true only when the DHCP provider parks unknown devices and Janus writes to it.
  const quarantined = settings.sync_mode === "apply" && hasCapability(features, "dhcp", "quarantine");
  const View = phone ? PhoneOverview : DesktopOverview;
  return <View data={data} quarantined={quarantined} />;
}
