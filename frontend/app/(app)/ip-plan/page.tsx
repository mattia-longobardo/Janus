"use client";

import { IpPlanDesktop } from "@/components/ipplan/desktop";
import { IpPlanPhone } from "@/components/ipplan/phone";
import { useIpPlan } from "@/components/ipplan/use-ip-plan";
import { usePhone } from "@/lib/layout";

export default function IpPlanPage() {
  const plan = useIpPlan();
  return usePhone() ? <IpPlanPhone plan={plan} /> : <IpPlanDesktop plan={plan} />;
}
