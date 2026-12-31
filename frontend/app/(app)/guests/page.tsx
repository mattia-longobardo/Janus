"use client";

import { useSearchParams } from "next/navigation";

import { DesktopGuests } from "@/components/guests/desktop";
import { PhoneGuests } from "@/components/guests/phone";
import { usePhone } from "@/lib/layout";

export default function GuestsPage() {
  const startAdding = useSearchParams().has("add");
  return usePhone() ? <PhoneGuests startAdding={startAdding} /> : <DesktopGuests startAdding={startAdding} />;
}
