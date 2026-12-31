"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { GroupGlyph, Icon } from "@/components/icons";
import { HoursTag } from "@/components/hours";
import { Status } from "@/components/kit/basics";
import { colorProps } from "@/lib/colors";
import { deviceIp } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { Look } from "@/lib/look";
import { stateOf, type State } from "@/lib/status";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

/** Phone: icon on a tint of the group's colour, status square in the corner. */
export function Tile({ look, state, large = false }: { look: Look; state?: State; large?: boolean }) {
  return (
    <span className={large ? "tile tile--lg" : "tile"} {...colorProps(look.color)}>
      <GroupGlyph name={look.icon} />
      {state && <i data-s={state} />}
    </span>
  );
}

/** Desktop: the group's icon with its colour on the left edge. */
export function GroupBadge({ look }: { look: Look }) {
  return <span className="gi" aria-hidden="true" {...colorProps(look.color)}><GroupGlyph name={look.icon} className="ui-svg" /></span>;
}

/** What the right side of a device row says: a problem state, or its access hours. */
export function DeviceTrail({ device }: { device: Device }) {
  const t = useT();
  const state = stateOf(device);
  return state === "ok" ? <HoursTag hours={device.hours} /> : <Status state={state}>{t(`common.state.${state}`)}</Status>;
}

/** Phone list row that opens the device page. */
export function DeviceRow({ device, look, meta }: { device: Device; look: Look; meta?: ReactNode }) {
  const t = useT();
  const format = useFormat();
  const state = stateOf(device);
  return (
    <li>
      <Link className="row" href={`/devices/${device.id}`}>
        <Tile look={look} state={state} />
        <span className="row__b">
          <span className="row__t">{device.name || t("common.unnamed")}</span>
          <span className="row__m" suppressHydrationWarning>
            {meta ?? <><span className="num">{deviceIp(device) ?? "—"}</span> · {device.online ? t("common.state.ok").toLowerCase() : format.ago(device.last_seen)}</>}
          </span>
        </span>
        <DeviceTrail device={device} />
        <Icon name="chevron" className="chev" />
      </Link>
    </li>
  );
}
