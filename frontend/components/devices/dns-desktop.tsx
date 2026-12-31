"use client";

import clsx from "clsx";

import { DnsBars, DnsGate, useDomainsFoot } from "@/components/devices/dns-parts";
import { DNS_PERIODS, useDns, type Dns, type DnsPeriod } from "@/components/devices/use-dns";
import { Icon } from "@/components/icons";
import { Pager, SearchBox, Segmented, Tag } from "@/components/kit/basics";
import { Card } from "@/components/kit/page";
import type { DomainSortKey, DomainView } from "@/lib/dns-types";
import { useT } from "@/lib/i18n";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

export function DesktopDns({ device }: { device: Device }) {
  const t = useT();
  const format = useFormat();
  const dns = useDns(device);
  const { data, peak, log } = dns;
  const share = (count: number, all: { count: number }[]) => `${format.number((count / Math.max(1, all.reduce((n, x) => n + x.count, 0))) * 100, { maximumFractionDigits: 1 })}%`;
  return (
    <>
      {log.available && device.last_ip && (
        <div className="bar">
          <select className="input" aria-label={t("devices.dns.period")} value={dns.period} onChange={(e) => dns.setPeriod(e.target.value as DnsPeriod)}>
            {DNS_PERIODS.map((p) => <option key={p} value={p}>{t(`devices.dns.p${p}`)}</option>)}
          </select>
        </div>
      )}
      <DnsGate dns={dns} device={device}>
        {data && (
          <>
            <p className="kpis">
              <span><b className="num">{format.number(data.totals.total)}</b>{t("devices.dns.kpi.queries")}</span>
              <span><b className="num">{format.number(data.totals.unique_domains)}</b>{t("devices.dns.kpi.domains")}</span>
              <span><b className="num">{format.number(data.totals.blocked)}</b>{t("devices.dns.kpi.blocked", { pct: format.number(data.totals.blocked_pct) })}</span>
              {peak && <span><b className="num">{format.dateTime(peak.start)}</b>{t("devices.dns.busiest")}</span>}
            </p>
            <div className="grid-2">
              <div className="col">
                <Card title={t("devices.dns.overTime")}>
                  <DnsBars dns={dns} max={168} />
                  <p className="legend2"><span><i />{t("devices.dns.resolved")}</span><span><i className="b" />{t("devices.dns.blocked")}</span></p>
                </Card>
                <Card title={t("devices.dns.types")}>
                  <dl className="kv">{data.query_types.map((q) => <Pair key={q.type} name={q.type} value={share(q.count, data.query_types)} />)}</dl>
                </Card>
                {data.statuses.length > 0 && (
                  <Card title={t("devices.dns.answers", { provider: log.provider })}>
                    <dl className="kv">{data.statuses.map((s) => <Pair key={s.status} name={s.status} value={share(s.count, data.statuses)} />)}</dl>
                  </Card>
                )}
              </div>
              <Domains dns={dns} />
            </div>
          </>
        )}
      </DnsGate>
    </>
  );
}

const Pair = ({ name, value }: { name: string; value: string }) => <><dt className="num">{name}</dt><dd className="num">{value}</dd></>;

function Domains({ dns }: { dns: Dns }) {
  const t = useT();
  const format = useFormat();
  const foot = useDomainsFoot(dns);
  const head = (key: DomainSortKey, label: string, className?: string) => {
    const dir = dns.sort.key === key ? dns.sort.dir : null;
    return (
      <th scope="col" className={className} aria-sort={dir ? (dir === "asc" ? "ascending" : "descending") : "none"}>
        <button type="button" className="srt" onClick={() => dns.toggleSort(key)}>{label}<Icon name="chevron" className={clsx("srt__i", dir && `is-${dir}`)} /></button>
      </th>
    );
  };
  return (
    <Card
      title={t("devices.dns.domains")}
      action={<Segmented<DomainView> label={t("devices.dns.which")} value={dns.view} onChange={dns.setView} options={[{ value: "all", label: t("common.all") }, { value: "blocked", label: t("devices.dns.viewBlocked") }, { value: "base", label: t("devices.dns.viewBase") }]} />}
      foot={foot && <small>{foot}</small>}
    >
      <div className="card__b--in"><SearchBox value={dns.query} onChange={dns.setQuery} label={t("devices.dns.search")} placeholder={t("devices.dns.search")} /></div>
      <table className="dt dt--dom">
        <thead><tr>
          {head("domain", t("devices.dns.domain"))}
          {head("count", t("devices.dns.count"), "ra c-n")}
          {head("last_seen", t("devices.dns.last"), "c-t")}
          <th scope="col" className="c-o">{t("devices.dns.outcome")}</th>
        </tr></thead>
        <tbody>
          {dns.shown.map((r) => (
            <tr key={r.domain}>
              <td className="num"><span className="clip" title={r.domain}>{r.domain}</span></td>
              <td className="ra num">{format.number(r.count)}</td>
              <td className="num">{format.dateTime(r.last_seen)}</td>
              <td>{r.blocked === null ? "—" : r.blocked ? <Tag tone="down">{t("devices.dns.outcomeBlocked")}</Tag> : <Tag>{t("devices.dns.outcomeOk")}</Tag>}</td>
            </tr>
          ))}
          {!dns.shown.length && <tr><td colSpan={4} className="muted">{t("devices.dns.noDomains")}</td></tr>}
        </tbody>
      </table>
      {dns.pager.pages > 1 && <Pager {...dns.pager} />}
    </Card>
  );
}
