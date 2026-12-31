"use client";

import { DnsBars, DnsGate, useDomainsFoot } from "@/components/devices/dns-parts";
import { DNS_PERIODS, useDns } from "@/components/devices/use-dns";
import { Pager, SearchBox, Status } from "@/components/kit/basics";
import { KvRow, Section } from "@/components/kit/page";
import type { DomainView } from "@/lib/dns-types";
import { useT } from "@/lib/i18n";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

const BARS = 36;

export function PhoneDns({ device }: { device: Device }) {
  const t = useT();
  const format = useFormat();
  const dns = useDns(device);
  const { data, log, peak } = dns;
  const foot = useDomainsFoot(dns);
  const views: [DomainView, string][] = [["all", t("common.all")], ["blocked", t("devices.dns.viewBlocked")], ["base", t("devices.dns.viewBase")]];
  return (
    <>
      {log.available && device.last_ip && (
        <div className="chips" role="group" aria-label={t("devices.dns.period")}>
          {DNS_PERIODS.map((p) => <button key={p} type="button" className="chip" aria-pressed={dns.period === p} onClick={() => dns.setPeriod(p)}>{t(`devices.dns.s${p}`)}</button>)}
        </div>
      )}
      <DnsGate dns={dns} device={device}>
        {data && (
          <>
            <Section title={t("devices.dns.overTime")}>
              <div className="list">
                <DnsBars dns={dns} max={BARS} />
                <p className="bars__f"><Status state="down">{t("devices.dns.blockedBy", { provider: log.provider })}</Status></p>
              </div>
            </Section>
            <Section>
              <ul className="list">
                <KvRow label={t("devices.dns.count")}><span className="num">{format.number(data.totals.total)}</span></KvRow>
                <KvRow label={t("devices.dns.blocked")}><span className="num">{format.number(data.totals.blocked)} ({format.number(data.totals.blocked_pct)}%)</span></KvRow>
                <KvRow label={t("devices.dns.domains")}><span className="num">{format.number(data.totals.unique_domains)}</span></KvRow>
                {peak && <KvRow label={t("devices.dns.busiestTitle")}><span className="num">{format.dateTime(peak.start)}</span></KvRow>}
              </ul>
            </Section>
            <Section title={t("devices.dns.topDomains")} foot={foot}>
              <div className="srch--in"><SearchBox value={dns.query} onChange={dns.setQuery} label={t("devices.dns.search")} placeholder={t("devices.dns.search")} /></div>
              <div className="chips" role="group" aria-label={t("devices.dns.which")}>
                {views.map(([v, label]) => <button key={v} type="button" className="chip" aria-pressed={dns.view === v} onClick={() => dns.setView(v)}>{label}</button>)}
              </div>
              {dns.shown.length === 0 ? <p className="list pad">{t("devices.dns.noDomains")}</p> : (
                <ul className="list">
                  {dns.shown.map((r) => (
                    <li key={r.domain} className="row row--kv">
                      <span className="row__b"><span className="dom">{r.domain}</span>{(r.blocked || r.last_seen) && <span className="row__m">{r.blocked && <Status state="down">{t("devices.dns.outcomeBlocked")}</Status>} <span className="num">{r.last_seen && format.dateTime(r.last_seen)}</span></span>}</span>
                      <span className="row__v num">{format.number(r.count)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {dns.pager.pages > 1 && <Pager {...dns.pager} />}
            </Section>
            <Section title={t("devices.dns.types")}>
              <ul className="list">{data.query_types.map((q) => <KvRow key={q.type} label={<span className="num">{q.type}</span>}><span className="num">{format.number(q.count)}</span></KvRow>)}</ul>
            </Section>
            {data.statuses.length > 0 && (
              <Section title={t("devices.dns.answers", { provider: log.provider })}>
                <ul className="list">{data.statuses.map((s) => <KvRow key={s.status} label={<span className="num">{s.status}</span>}><span className="num">{format.number(s.count)}</span></KvRow>)}</ul>
              </Section>
            )}
          </>
        )}
      </DnsGate>
    </>
  );
}
