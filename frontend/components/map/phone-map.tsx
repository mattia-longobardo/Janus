"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { DeviceTrail, Tile } from "@/components/device-row";
import { Icon } from "@/components/icons";
import { Btn } from "@/components/kit/basics";
import { PhonePage, Section } from "@/components/kit/page";
import { Banner, EmptyState, ErrorState, Skeleton } from "@/components/kit/states";
import { LinkFilter } from "@/components/link-filter";
import { childrenOf, visibleIds, type LinkFilter as LinkValue } from "@/components/map/tree";
import { useMap } from "@/components/map/use-map";
import { deviceIp, ipSortKey } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { groupLook } from "@/lib/look";
import { groupKey } from "@/lib/map-layout";
import { stateOf } from "@/lib/status";
import type { Device } from "@/lib/types";

const byIp = (a: Device, b: Device) => ipSortKey(deviceIp(a)) - ipSortKey(deviceIp(b)) || a.name.localeCompare(b.name);

/** The topology as a tree to read with the thumb: Internet, gateway, then what hangs from each device. Read only. */
export function PhoneMap() {
  const { t, rich } = useI18n();
  const state = useMap();
  const [filter, setFilter] = useState<LinkValue>("all");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const { devices, groups, topo, up, look } = state;

  const toggle = (id: string) => setOpen((now) => {
    const next = new Set(now);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  /** Row plus, when something hangs from it, a 44 px button that opens the branch. */
  const branch = (id: string, name: string, row: ReactNode, n: number, kids: () => ReactNode, fixed = false) => {
    const shown = fixed || open.has(id);
    return (
      <li key={id}>
        <div className="tw">
          {row}
          {n > 0 && !fixed && (
            <button type="button" className="tg" aria-expanded={shown} aria-controls={`kids-${id}`} aria-label={t(shown ? "map.close" : "map.open", { n, name })} onClick={() => toggle(id)}><Icon name="chevron" /></button>
          )}
        </div>
        {n > 0 && <ul id={`kids-${id}`} hidden={!shown}>{shown && kids()}</ul>}
      </li>
    );
  };

  const keep = visibleIds(devices, up, topo.role, { link: filter, groupId: null });
  const visible = devices.filter((d) => keep.has(d.id)).sort(byIp);
  const children = childrenOf(visible, up);
  const node = (d: Device): ReactNode => {
    const kids = children.get(d.id) ?? [];
    const gateway = topo.role.get(d.id) === "gateway";
    const kind = up.get(d.id)?.link?.kind;
    const about = gateway ? t("map.gateway") : kids.length ? t("map.connected", { n: kids.length }) : kind ? t(kind === "wifi" ? "map.wifi" : "map.byCable") : null;
    return branch(d.id, d.name, (
      <Link className="row" href={`/devices/${d.id}`}>
        <Tile look={look(d)} state={stateOf(d)} />
        <span className="row__b">
          <span className="row__t">{d.name || t("common.unnamed")}</span>
          <span className="row__m"><span className="num">{deviceIp(d) ?? "—"}</span>{about && ` · ${about}`}</span>
        </span>
        <DeviceTrail device={d} />
      </Link>
    ), kids.length, () => kids.map(node), gateway);
  };

  // Roots: the gateway, and gear with nothing above it when the gateway is not among the devices.
  const roots = visible.filter((d) => !up.has(d.id) && (topo.depth.has(d.id) || children.has(d.id)));
  const loose = filter === "all" ? visible.filter((d) => !up.has(d.id) && !roots.includes(d)) : [];
  const looseGroups = [...groups.map((g) => ({ key: `g${g.id}`, name: g.name, look: groupLook(g) })),
    { key: "ungrouped", name: t("common.infrastructure"), look: { icon: "router" as const, color: null } },
    { key: "pending", name: t("common.access.pending"), look: { icon: "device" as const, color: null } }]
    .map((g) => ({ ...g, devices: loose.filter((d) => groupKey(d) === g.key) })).filter((g) => g.devices.length > 0);

  return (
    <PhonePage title={t("shell.map")} sub={t("map.sub")} actions={<Link className="ib" href="/map?view=board" aria-label={t("map.board")}>3D</Link>}>
      <LinkFilter value={filter} onChange={setFilter} />
      {state.error && state.ready && <Banner title={t("common.loadError")} action={<Btn onClick={() => void state.reload()}>{t("common.retry")}</Btn>}>{state.error}</Banner>}
      {!state.ready && (state.error ? <ErrorState title={t("common.loadError")} text={state.error} onRetry={() => void state.reload()} /> : <div className="list"><Skeleton rows={7} /></div>)}
      {state.ready && devices.length === 0 && <EmptyState icon="map" title={t("map.empty")} text={t("map.emptyText")} />}
      {state.ready && devices.length > 0 && (filter === "all" || visible.some((d) => up.get(d.id)?.link) ? (
        <>
          <section className="sec sec--first" aria-label={t("map.topology")}>
            <ul className="tree list">
              <li>
                <div className="tw"><div className="row row--still"><span className="tile"><Icon name="modem" /></span><span className="row__b"><span className="row__t">{t("map.internet")}</span><span className="row__m">{t("map.modemMeta")}</span></span></div></div>
                {roots.length > 0 && <ul>{roots.map(node)}</ul>}
              </li>
            </ul>
            <p className="sec__f">{t("map.treeHelp")}</p>
          </section>
          {looseGroups.length > 0 && (
            <Section title={t("map.unsetTitle")} foot={t("map.unsetHelp")}>
              <ul className="tree list">
                {looseGroups.map((g) => branch(g.key, g.name, (
                  <div className="row row--still"><Tile look={g.look} /><span className="row__b"><span className="row__t">{g.name}</span><span className="row__m">{rich("common.devices", { n: <span className="num">{g.devices.length}</span> }, g.devices.length)}</span></span></div>
                ), g.devices.length, () => g.devices.map(node)))}
              </ul>
            </Section>
          )}
        </>
      ) : (
        <EmptyState icon="search" title={t("map.noMatch")} text={t("map.noMatchText")}><Btn onClick={() => setFilter("all")}>{t("map.clearFilters")}</Btn></EmptyState>
      ))}
    </PhonePage>
  );
}
