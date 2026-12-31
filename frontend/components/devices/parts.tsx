"use client";

import { Tag } from "@/components/kit/basics";
import { Banner } from "@/components/kit/states";
import { useT } from "@/lib/i18n";
import { issueSummary } from "@/lib/issues";
import { useSettings } from "@/lib/settings-context";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

const KNOWN = ["ip_mismatch", "ip_conflict", "risk"] as const;

/** A device problem in one or two words; the whole sentence is its tooltip and is on the device page. */
export function IssueTag({ device }: { device: Pick<Device, "issues" | "health"> }) {
  const t = useT();
  const first = device.issues.find((i) => i.severity === "critical") ?? device.issues[0];
  if (device.health === "ok" || !first) return null;
  const kind = KNOWN.find((k) => k === first.kind) ?? "other";
  return <span title={issueSummary(device, t)}><Tag tone={device.health === "critical" ? "down" : "warn"}>{t(`devices.issue.${kind}`)}</Tag></span>;
}

/** The ARP scanner stopped: what follows is old. */
export function ScannerBanner() {
  const t = useT();
  const since = useSettings().settings.status.sentinel_down_since;
  const format = useFormat();
  if (!since) return null;
  return <div className="banners"><Banner tone="wait" title={t("devices.scannerDown")}>{t("devices.scannerDownText", { when: format.dateTime(since) })}</Banner></div>;
}
