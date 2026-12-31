"use client";

import Link from "next/link";

import { Status, Tag } from "@/components/kit/basics";
import { useT } from "@/lib/i18n";

import { uplinkText, uptimeText, type UnifiClient } from "./clients";
import { Signal } from "./signal";

export function ClientTable({ clients }: { clients: UnifiClient[] }) {
  const t = useT();
  return (
    <table className="dt">
      <caption className="vh">{t("shell.unifiClients")}</caption>
      <thead>
        <tr>
          <th scope="col">{t("network.clients.client")}</th><th scope="col">{t("common.status")}</th><th scope="col" className="ra">IP</th><th scope="col">MAC</th>
          <th scope="col">{t("network.clients.uplink")}</th><th scope="col">{t("network.clients.ssid")}</th><th scope="col">{t("network.clients.signal")}</th><th scope="col" className="ra">{t("network.clients.uptime")}</th>
        </tr>
      </thead>
      <tbody>
        {clients.map((c) => (
          <tr key={c.mac} className="r">
            <td>{c.device_id
              ? <Link className="nm" href={`/devices/${c.device_id}`}>{c.name || t("network.clients.unnamed")}</Link>
              : <span className="nm">{c.name || t("network.clients.unnamed")} <Tag>{t("network.clients.unknown")}</Tag></span>}</td>
            <td><Status state={c.online ? "ok" : "off"}>{t(c.online ? "common.state.ok" : "common.state.off")}</Status></td>
            <td className="ra num">{c.ip ?? "—"}</td>
            <td className="num">{c.mac}</td>
            <td>{uplinkText(c.uplink, t)}</td>
            <td>{c.ssid || "—"}</td>
            <td><Signal value={c.signal} /></td>
            <td className="ra num">{uptimeText(c.uptime_s, t)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
