export interface DnsBucket {
  start: string;
  total: number;
  blocked: number;
}

export interface DnsDomainRow {
  domain: string;
  base: string;
  count: number;
  blocked: boolean;
  last_seen: string | null;
}

export interface DnsAnalysis {
  hours: number;
  bucket_seconds: number;
  totals: {
    total: number;
    sampled: number;
    truncated: boolean;
    blocked: number;
    blocked_pct: number;
    unique_domains: number;
  };
  timeline: DnsBucket[];
  domains: DnsDomainRow[];
  blocked_domains: { domain: string; count: number }[];
  base_domains: { domain: string; count: number }[];
  query_types: { type: string; count: number }[];
  statuses: { status: string; count: number; blocked: boolean }[];
  replies: { type: string; count: number }[];
}

export type DomainSortKey = "domain" | "count" | "last_seen";
export type DomainView = "all" | "blocked" | "base";
/** A line of the table: `blocked` is null when the details do not say (a base domain outside the listed ones). */
export type DomainLine = { domain: string; count: number; blocked: boolean | null; last_seen: string | null };

/** The lines of one view. The API lists the most requested domains only, and the blocked and base ones on their own. */
export function domainLines(data: Pick<DnsAnalysis, "domains" | "blocked_domains" | "base_domains">, view: DomainView): DomainLine[] {
  if (view === "all") return data.domains;
  if (view === "blocked") {
    const listed = data.domains.filter((d) => d.blocked);
    const names = new Set(listed.map((d) => d.domain));
    return [...listed, ...data.blocked_domains.filter((d) => !names.has(d.domain)).map((d) => ({ ...d, blocked: true, last_seen: null }))];
  }
  return data.base_domains.map(({ domain, count }) => {
    const parts = data.domains.filter((d) => d.base === domain);
    const last = parts.map((d) => d.last_seen ?? "").sort().at(-1);
    return { domain, count, blocked: parts.length ? parts.every((d) => d.blocked) : null, last_seen: last || null };
  });
}

export function sortDomains(rows: readonly DomainLine[], key: DomainSortKey, dir: "asc" | "desc"): DomainLine[] {
  const sign = dir === "asc" ? 1 : -1;
  const compare: Record<DomainSortKey, (a: DomainLine, b: DomainLine) => number> = {
    domain: (a, b) => a.domain.localeCompare(b.domain),
    count: (a, b) => a.count - b.count,
    last_seen: (a, b) => Date.parse(a.last_seen ?? "1970-01-01") - Date.parse(b.last_seen ?? "1970-01-01"),
  };
  return [...rows].sort((a, b) => sign * compare[key](a, b) || b.count - a.count);
}

export function searchDomains(rows: readonly DomainLine[], query: string): DomainLine[] {
  const q = query.trim().toLowerCase();
  return q ? rows.filter((r) => r.domain.toLowerCase().includes(q)) : [...rows];
}

export function busiest(timeline: readonly DnsBucket[]): DnsBucket | null {
  return timeline.reduce<DnsBucket | null>((best, b) => (b.total > 0 && (!best || b.total > best.total) ? b : best), null);
}

/** Joins neighbours until at most `max` bars are left: 168 hours do not fit on a phone. */
export function mergeBuckets(timeline: readonly DnsBucket[], max: number): DnsBucket[] {
  const step = Math.ceil(timeline.length / max);
  if (step <= 1) return [...timeline];
  return Array.from({ length: Math.ceil(timeline.length / step) }, (_, i) => {
    const part = timeline.slice(i * step, (i + 1) * step);
    return { start: part[0].start, total: part.reduce((n, b) => n + b.total, 0), blocked: part.reduce((n, b) => n + b.blocked, 0) };
  });
}
