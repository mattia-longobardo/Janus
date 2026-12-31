"use client";

import { useState } from "react";

import { Icon } from "@/components/icons";
import { LinkBtn, Status, Tag } from "@/components/kit/basics";
import { Sheet } from "@/components/kit/dialogs";
import { KvRow } from "@/components/kit/page";
import { Note } from "@/components/kit/states";
import { useT } from "@/lib/i18n";

import { uplinkDevice, uplinkText, uptimeText, type UnifiClient } from "./clients";
import { Signal } from "./signal";

/** Phone: grouped by access point or switch, the offline ones last. A tap opens the details. */
export function ClientList({ clients }: { clients: UnifiClient[] }) {
  const t = useT();
  const [open, setOpen] = useState<UnifiClient | null>(null);
  const groups = new Map<string, UnifiClient[]>();
  for (const c of clients.filter((x) => x.online)) {
    const key = c.uplink ? uplinkDevice(c.uplink) : t("network.clients.noUplink");
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const offline = clients.filter((c) => !c.online);
  const sections = [...[...groups].sort(([a], [b]) => a.localeCompare(b)), ...(offline.length ? [[t("common.state.off"), offline] as const] : [])];
  const name = (c: UnifiClient) => c.name || t("network.clients.unnamed");

  return (
    <>
      {sections.map(([title, list]) => (
        <section key={title}>
          <h2 className="gh gh--name">{title} <span className="num">{list.length}</span></h2>
          <ul className="list">
            {list.map((c) => (
              <li key={c.mac}>
                <button type="button" className="row" aria-haspopup="dialog" onClick={() => setOpen(c)}>
                  <span className="row__b">
                    <span className="row__t">{name(c)}</span>
                    <span className="row__m">{c.online ? <><span className="num">{c.ip ?? "—"}</span> · {c.ssid ?? uplinkText(c.uplink, t)}</> : <span className="num">{c.mac}</span>}</span>
                  </span>
                  {!c.device_id && <Tag>{t("network.clients.unknown")}</Tag>}
                  {c.signal !== null && <span className="row__v"><Signal value={c.signal} dbm={false} /></span>}
                  <Icon name="chevron" className="chev" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {open && (
        <Sheet title={name(open)} onClose={() => setOpen(null)}>
          <ul className="list">
            <KvRow label={t("common.status")}><Status state={open.online ? "ok" : "off"}>{t(open.online ? "common.state.ok" : "common.state.off")}</Status></KvRow>
            <KvRow label="IP"><span className="num">{open.ip ?? "—"}</span></KvRow>
            <KvRow label="MAC"><span className="num">{open.mac}</span></KvRow>
            <KvRow label={t("network.clients.uplink")}>{uplinkText(open.uplink, t)}</KvRow>
            <KvRow label={t("network.clients.ssid")}>{open.ssid || "—"}</KvRow>
            <KvRow label={t("network.clients.signal")}><Signal value={open.signal} /></KvRow>
            <KvRow label={t("network.clients.uptime")}><span className="num">{uptimeText(open.uptime_s, t)}</span></KvRow>
          </ul>
          <div className="sheet__b sheet__b--gap">
            {open.device_id ? <LinkBtn href={`/devices/${open.device_id}`}>{t("network.clients.open")}</LinkBtn> : <Note>{t("network.clients.unknownText")}</Note>}
          </div>
        </Sheet>
      )}
    </>
  );
}
