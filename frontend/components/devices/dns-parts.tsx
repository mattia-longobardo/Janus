"use client";

import type { ReactNode } from "react";

import { DOMAINS_LISTED, type Dns } from "@/components/devices/use-dns";
import { Btn, LinkBtn } from "@/components/kit/basics";
import { Banner, EmptyState, ErrorState, Note, Skeleton } from "@/components/kit/states";
import { mergeBuckets } from "@/lib/dns-types";
import { useT } from "@/lib/i18n";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";
import { vars } from "@/lib/vars";

/** Everything that can be missing before there are queries to show: a provider with a log, an address, an answer, a query. */
export function DnsGate({ dns, device, children }: { dns: Dns; device: Device; children: ReactNode }) {
  const t = useT();
  const { log, data, error } = dns;
  if (!log.loaded) return <Skeleton rows={6} />;
  if (!log.available) return <EmptyState icon="dhcp" title={t("devices.dns.noProvider")} text={t("devices.dns.noProviderText")}><LinkBtn href="/settings#providers">{t("devices.dns.openProviders")}</LinkBtn></EmptyState>;
  if (!device.last_ip) return <EmptyState icon="dhcp" title={t("devices.dns.noIp")} text={t("devices.dns.noIpText")} />;
  if (!data) return error ? <ErrorState title={t("devices.dns.loadError")} text={error} onRetry={() => void dns.reload()} /> : <Skeleton rows={6} />;
  return (
    <>
      {error && <div className="banners"><Banner title={t("devices.dns.loadError")} action={<Btn onClick={() => void dns.reload()}>{t("common.retry")}</Btn>}>{error}</Banner></div>}
      {data.totals.truncated && <Note>{t("devices.dns.sampled", { provider: log.provider, total: data.totals.total, sampled: data.totals.sampled })}</Note>}
      {data.totals.total === 0 ? <EmptyState icon="search" title={t("devices.dns.none")} text={t("devices.dns.noneText")} /> : children}
    </>
  );
}

/** Queries over the period, the blocked share on top; at most `max` bars. */
export function DnsBars({ dns, max }: { dns: Dns; max: number }) {
  const t = useT();
  const format = useFormat();
  const bars = mergeBuckets(dns.data?.timeline ?? [], max);
  const top = Math.max(1, ...bars.map((b) => b.total));
  const peak = bars.reduce((best, b) => (b.total > best.total ? b : best), bars[0]);
  const label = (iso: string) => (Number(dns.period) > 24 ? format.dateTime(iso) : format.time(iso));
  const ticks = bars.length > 2 ? [0, Math.floor(bars.length / 2), bars.length - 1] : [0];
  if (!peak) return null;
  return (
    <>
      <div className="bars bars--n" role="img" aria-label={t("devices.dns.overTimeAlt", { n: peak.total, when: format.dateTime(peak.start) })} {...vars({ "--n": String(bars.length), "--gap": bars.length > 48 ? "1px" : "3px" })}>
        {bars.map((b) => (
          <span key={b.start} title={t("devices.dns.bar", { when: format.dateTime(b.start), total: b.total, blocked: b.blocked })}>
            <b {...vars({ height: `${((b.total - b.blocked) / top) * 100}%` })} />
            <b {...vars({ height: `${(b.blocked / top) * 100}%` })} />
          </span>
        ))}
      </div>
      <div className="bars__x num" aria-hidden="true">{ticks.map((i) => <span key={i}>{label(bars[i].start)}</span>)}</div>
    </>
  );
}

/** Why the table may not list everything. */
export function useDomainsFoot(dns: Dns): string | undefined {
  const t = useT();
  return dns.view === "all" && (dns.data?.domains.length ?? 0) >= DOMAINS_LISTED ? t("devices.dns.top", { n: DOMAINS_LISTED }) : undefined;
}
