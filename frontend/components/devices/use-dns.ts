"use client";

import { useMemo, useState } from "react";

import { busiest, domainLines, searchDomains, sortDomains, type DnsAnalysis, type DomainSortKey, type DomainView } from "@/lib/dns-types";
import { useFeatures } from "@/lib/features";
import { hasCapability } from "@/lib/provider-status";
import type { Device } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

export const DNS_PERIODS = ["1", "6", "24", "72", "168"] as const;
export type DnsPeriod = (typeof DNS_PERIODS)[number];
/** GET /dns/analysis lists this many domains at most. */
export const DOMAINS_LISTED = 200;
const PER_PAGE = 25;

/** Does the network keep a query log Janus can read, and what is the provider called. */
export function useDnsLog() {
  const { features } = useFeatures();
  return { loaded: features !== null, available: hasCapability(features, "dns", "dns_query_log"), provider: features?.providers?.dns?.label ?? "DNS" };
}

export function useDns(device: Pick<Device, "id" | "last_ip">) {
  const log = useDnsLog();
  const [period, setPeriod] = useState<DnsPeriod>("24");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<DomainView>("all");
  const [sort, setSort] = useState<{ key: DomainSortKey; dir: "asc" | "desc" }>({ key: "count", dir: "desc" });
  const [page, setPage] = useState(0);
  const res = useResource<DnsAnalysis>(log.available && device.last_ip ? `/devices/${device.id}/dns/analysis?hours=${period}` : null);
  const data = res.data;
  const rows = useMemo(() => (data ? sortDomains(searchDomains(domainLines(data, view), query), sort.key, sort.dir) : []), [data, view, query, sort]);
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const at = Math.min(page, pages - 1);
  const first = <V,>(set: (value: V) => void) => (value: V) => { set(value); setPage(0); };
  return {
    log, data, error: res.error, reload: res.reload, period, query, view, sort,
    setPeriod: first(setPeriod), setQuery: first(setQuery), setView: first(setView),
    toggleSort: first((key: DomainSortKey) => setSort((now) => (now.key === key ? { key, dir: now.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "domain" ? "asc" : "desc" }))),
    rows, shown: rows.slice(at * PER_PAGE, (at + 1) * PER_PAGE),
    pager: { page: at, pages, onPage: setPage, first: rows.length ? at * PER_PAGE + 1 : 0, last: Math.min(rows.length, (at + 1) * PER_PAGE), total: rows.length },
    peak: data ? busiest(data.timeline) : null,
  };
}
export type Dns = ReturnType<typeof useDns>;
