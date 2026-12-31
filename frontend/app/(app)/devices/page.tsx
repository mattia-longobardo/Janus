"use client";

import { DesktopDevices } from "@/components/devices/desktop";
import { PhoneDevices } from "@/components/devices/phone";
import { usePhone } from "@/lib/layout";

export default function DevicesPage() {
  return usePhone() ? <PhoneDevices /> : <DesktopDevices />;
}
