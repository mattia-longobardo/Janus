"use client";

import { DesktopPending } from "@/components/pending/desktop";
import { PhonePending } from "@/components/pending/phone";
import { usePhone } from "@/lib/layout";

export default function PendingPage() {
  return usePhone() ? <PhonePending /> : <DesktopPending />;
}
