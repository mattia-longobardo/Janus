"use client";

import { GROUP_ICON_KEYS, GroupGlyph, isGroupIcon, type GroupIconKey } from "@/components/icons";
import { RadioGroup } from "@/components/kit/basics";
import { useCanEdit } from "@/lib/can-edit";
import { colorProps, PALETTE, paletteKey, type PaletteKey } from "@/lib/colors";
import { useT } from "@/lib/i18n";

/** Colour and icon of a group or of the guests. A saved colour near a palette one shows as that one, the others as custom. */
export function LookFields({ color, icon, onColor, onIcon }: { color: string; icon: string; onColor: (hex: string) => void; onIcon: (key: string) => void }) {
  const t = useT();
  const canEdit = useCanEdit();
  const key = paletteKey(color);
  return (
    <>
      <div className="fld">
        <span aria-hidden="true">{t("common.colour")}</span>
        <div className="swatches">
          <RadioGroup<PaletteKey>
            label={t("common.colour")}
            className="fs"
            value={key}
            options={PALETTE.map((c) => ({ value: c.key, label: t(`groups.colour.${c.key}`) }))}
            onChange={(k) => onColor(PALETTE.find((c) => c.key === k)!.hex)}
            render={(o) => ({ children: <span className="vh">{o.label}</span>, props: { "data-g": o.value, title: o.label } })}
          />
          <label className={key ? "cust" : "cust is-on"}>
            <input type="color" value={color.toLowerCase()} disabled={!canEdit} aria-label={t("groups.colour.custom")} onChange={(e) => onColor(e.target.value.toUpperCase())} />
          </label>
        </div>
      </div>
      <div className="fld" {...colorProps(color)}>
        <span aria-hidden="true">{t("common.icon")}</span>
        <RadioGroup<GroupIconKey>
          label={t("common.icon")}
          className="icons"
          value={isGroupIcon(icon) ? icon : "device"}
          options={GROUP_ICON_KEYS.map((k) => ({ value: k, label: t(`groups.icon.${k}`) }))}
          onChange={onIcon}
          render={(o) => ({ children: <GroupGlyph name={o.value} className="ui-svg" />, props: { "aria-label": o.label, title: o.label } })}
        />
      </div>
    </>
  );
}
