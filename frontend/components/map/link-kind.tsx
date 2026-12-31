"use client";

import { RadioGroup } from "@/components/kit/basics";
import { useT } from "@/lib/i18n";
import type { MapLink } from "@/lib/types";

export function LinkKind({ value, disabled, onChange }: { value: MapLink["kind"]; disabled: boolean; onChange: (kind: MapLink["kind"]) => void }) {
  const t = useT();
  return (
    <RadioGroup<MapLink["kind"]>
      label={t("map.connection")} className="seg3" value={value} disabled={disabled} onChange={onChange}
      options={[{ value: "wired", label: t("map.wired") }, { value: "wifi", label: t("map.wifi") }]}
    />
  );
}
