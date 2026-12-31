"use client";

import clsx from "clsx";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";

import { GroupBadge } from "@/components/device-row";
import { IssueTag } from "@/components/devices/parts";
import { RowMenu, type MenuItem } from "@/components/devices/row-menu";
import { sectionsOf, sortDevices, type Section, type Sort, type SortKey } from "@/components/devices/sort";
import { useLinks } from "@/components/devices/use-links";
import type { DeviceList } from "@/components/devices/use-list";
import { HoursTag } from "@/components/hours";
import { Icon } from "@/components/icons";
import { Status, Tag } from "@/components/kit/basics";
import { colorProps } from "@/lib/colors";
import { rangeText } from "@/lib/devices";
import { deviceIp } from "@/lib/format";
import { useT, type Key } from "@/lib/i18n";
import { stateOf } from "@/lib/status";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

const COLUMNS: { key: SortKey | "link"; label: Key | "IP" | "MAC"; className?: string }[] = [
  { key: "name", label: "common.name" },
  { key: "status", label: "common.status" },
  { key: "access", label: "common.access", className: "hide-m" },
  { key: "ip", label: "IP", className: "ra" },
  { key: "mac", label: "MAC", className: "hide-m" },
  { key: "vendor", label: "devices.vendor", className: "hide-l" },
  { key: "link", label: "devices.connection", className: "hide-l" },
  { key: "seen", label: "devices.seen", className: "hide-m" },
];

export function DeviceTable({ list }: { list: DeviceList }) {
  const t = useT();
  const [sort, setSort] = useState<Sort | null>(null);
  const links = useLinks(list.devices);
  const { shown, selected, filter } = list;
  const columns = COLUMNS.filter((c) => c.key !== "link" || links.known);
  const span = columns.length + 2;
  const row = (device: Device) => <Row key={device.id} device={device} list={list} connection={links.known ? links.connection(device.id) : null} />;

  return (
    <div className="tw">
      <table className="dt">
        <caption className="vh">{t("devices.title")}</caption>
        <thead><tr>
          <th className="c-chk"><AllBox checked={selected.length === shown.length} some={selected.length > 0} onChange={(on) => list.select(on ? shown : [])} /></th>
          {columns.map((c) => {
            const label = c.label === "IP" || c.label === "MAC" ? c.label : t(c.label);
            if (c.key === "link") return <th key={c.key} scope="col" className={c.className}>{label}</th>;
            const key = c.key;
            const dir = sort?.key === key ? sort.dir : null;
            return (
              <th key={key} scope="col" className={c.className} aria-sort={dir ? (dir === "asc" ? "ascending" : "descending") : "none"}>
                <button type="button" className="srt" title={t("devices.sortBy", { column: label })} onClick={() => setSort({ key, dir: dir === "asc" ? "desc" : "asc" })}>
                  {label}<Icon name="chevron" className={clsx("srt__i", dir && `is-${dir}`)} />
                </button>
              </th>
            );
          })}
          <th scope="col"><span className="vh">{t("devices.actions")}</span></th>
        </tr></thead>
        <tbody>
          {filter.flat ? sortDevices(shown, sort).map(row) : sectionsOf(shown, list.groups).map((s) => (
            <Fragment key={s.id}>
              <tr className="gh"><td colSpan={span}><Heading section={s} /></td></tr>
              {sortDevices(s.devices, sort).map(row)}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function useSectionName() {
  const t = useT();
  return (s: Section) => s.group?.name ?? t(s.id === "pending" ? "common.access.pending" : "common.infrastructure");
}

function Heading({ section: s }: { section: Section }) {
  const t = useT();
  const name = useSectionName();
  const online = s.devices.filter((d) => d.online).length;
  return (
    <>
      {s.group && <i className="gc" {...colorProps(s.group.color)} />} {name(s)}
      <span className="muted num">{t("devices.onlineOf", { online, total: s.devices.length })}{s.group && ` · ${rangeText(s.group)}`}</span>
      {s.id === "pending" && <Link className="gh__a" href="/pending">{t("devices.approve")}</Link>}
    </>
  );
}

function AllBox({ checked, some, onChange }: { checked: boolean; some: boolean; onChange: (on: boolean) => void }) {
  const t = useT();
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (box.current) box.current.indeterminate = some && !checked; }, [some, checked]);
  return <label className="hit"><input ref={box} type="checkbox" aria-label={t("devices.selectAll")} checked={checked} onChange={(e) => onChange(e.target.checked)} /></label>;
}

function Row({ device: d, list, connection }: { device: Device; list: DeviceList; connection: string | null }) {
  const t = useT();
  const format = useFormat();
  const state = stateOf(d);
  const picked = list.selected.includes(d);
  const ip = deviceIp(d);
  const items: MenuItem[] = [{ label: t("devices.open"), href: `/devices/${d.id}` }];
  if (d.access === "pending") items.push({ label: t("devices.approve"), href: `/pending#${d.id}` });
  if (d.access === "blocked") items.push(d.group_id === null ? { label: t("devices.approve"), href: `/devices/${d.id}` } : { label: t("common.unblock"), onClick: () => void list.actions.unblock(d) });
  else items.push({ label: t("common.block"), onClick: () => void list.actions.block([d]) });
  items.push({ label: t("common.delete"), danger: true, onClick: () => void list.actions.remove([d]) });

  return (
    <tr className={clsx("r", picked && "is-sel")}>
      <td className="c-chk"><label className="hit"><input type="checkbox" aria-label={t("devices.selectNamed", { name: d.name })} checked={picked} onChange={() => list.toggle(d.id)} /></label></td>
      <td>
        <span className="nmc">
          <Link className="nm" href={`/devices/${d.id}`}>
            <GroupBadge look={list.look(d)} />
            <span>{d.name || t("common.unnamed")}<span className="sub2">{t(`common.access.${d.access}`)}{list.filter.flat && ` · ${list.groupName(d)}`}</span></span>
          </Link>
          <IssueTag device={d} />
          {d.private_mac && <Tag>{t("common.privateMac")}</Tag>}
        </span>
      </td>
      <td><Status state={state}>{t(`common.state.${state}`)}</Status></td>
      <td className="hide-m">{t(`common.access.${d.access}`)} <HoursTag hours={d.hours} /></td>
      <td className="ra num">{d.static_ip ?? <span className="muted">{ip ?? "—"}</span>}</td>
      <td className="hide-m num">{d.mac ?? "—"}</td>
      <td className="hide-l"><span className="clip" title={d.vendor ?? undefined}>{d.vendor ?? "—"}</span></td>
      {connection !== null && <td className="hide-l"><span className="clip" title={connection}>{connection || "—"}</span></td>}
      <td className="hide-m num" title={format.dateTime(d.last_seen)} suppressHydrationWarning>{d.online ? t("common.ago.now") : format.ago(d.last_seen)}</td>
      <td className="ra"><RowMenu label={t("devices.moreFor", { name: d.name })} items={items} /></td>
    </tr>
  );
}
