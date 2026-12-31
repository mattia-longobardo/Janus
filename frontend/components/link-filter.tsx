"use client";

import { Segmented } from "@/components/kit/basics";
import { useT } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";

type LinkFilterValue = "all" | "wired" | "wifi";

/** Everything, by cable or by Wi-Fi: chips on the phone, segments on the desktop. */
export function LinkFilter({ value, onChange }: { value: LinkFilterValue; onChange: (value: LinkFilterValue) => void }) {
  const t = useT();
  const phone = usePhone();
  const options = [{ value: "all", label: t("common.all") }, { value: "wired", label: t("map.wired") }, { value: "wifi", label: t("map.wifi") }] as const;
  if (!phone) return <Segmented<LinkFilterValue> label={t("map.connection")} value={value} options={options} onChange={onChange} />;
  return (
    <div className="chips" role="group" aria-label={t("map.connection")}>
      {options.map((o) => (
        <button key={o.value} type="button" className="chip" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}
