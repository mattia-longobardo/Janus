"use client";

import { Icon } from "@/components/icons";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import type { Hours } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

const KIND = { out: "out", applying: "app", unsupported: "no", dry_run: "dry" } as const;

/**
 * Clock and word when the access hours change something: nothing while the Internet is on, or in hours on a provider
 * that cannot apply them. `of` picks the wording: about a group, or about one device.
 */
export function HoursTag({ hours, of = "device" }: { hours: Hours | null | undefined; of?: "device" | "group" }) {
  const t = useT();
  if (!hours || hours.state === "on") return null;
  if (of === "device" && hours.in_hours && (hours.state === "unsupported" || hours.state === "dry_run")) return null;
  const text = of === "device" && hours.state === "unsupported" ? t("hours.tag.unsupportedDevice")
    : of === "device" && hours.state === "dry_run" ? t("hours.tag.dryDevice")
    : t(`hours.tag.${hours.state}`);
  return <span className="htag" data-k={KIND[hours.state]}><Icon name="clock" /><span>{text}</span></span>;
}

/** One sentence about what the hours do now and when that changes. */
export function useHoursText(): (hours: Hours) => string {
  const t = useT();
  const format = useFormat();
  const provider = useFeatures().features?.providers?.dhcp?.label ?? "DHCP";
  return (hours) => {
    const when = hours.changes_at ? format.when(hours.changes_at) : null;
    switch (hours.state) {
      case "on":
        return when ? t("hours.text.on", { when }) : t("hours.text.onAlways");
      case "out":
        return when ? t("hours.text.out", { when }) : t("hours.text.outNever");
      case "applying": {
        const by = hours.applies_by ? format.when(hours.applies_by) : null;
        if (hours.in_hours) return by ? t("hours.text.applyingOnBy", { when: by }) : t("hours.text.applyingOn");
        return by ? t("hours.text.applyingOffBy", { when: by }) : t("hours.text.applyingOff");
      }
      case "dry_run":
        return t(hours.written ? "hours.text.dryWritten" : "hours.text.dry");
      case "unsupported":
        return t("hours.text.unsupported", { provider });
    }
  };
}
