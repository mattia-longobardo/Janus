"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { filterDevices, type StateFilter } from "@/lib/filter";
import type { Access, Device } from "@/lib/types";

/** Filters of the list, kept in the address: ?q text, ?s status, ?a access, ?g group id or "none", ?flat no group headings. */
export interface ListFilter {
  q: string;
  s: StateFilter;
  a: Access | "all";
  g: number | "none" | "all";
  flat: boolean;
}

export const STATES = ["online", "offline", "blocked", "issues", "out"] as const satisfies StateFilter[];
export const ACCESSES = ["authorized", "lan_only", "pending", "blocked"] as const satisfies Access[];
const NO_FILTER = { q: "", s: "all", a: "all", g: "all" } as const;

const oneOf = <V extends string>(list: readonly V[], value: string | null) => list.find((v) => v === value) ?? "all";

export function parseFilter(search: string): ListFilter {
  const params = new URLSearchParams(search);
  const g = params.get("g") ?? "";
  return {
    q: params.get("q") ?? "",
    s: oneOf(STATES, params.get("s")),
    a: oneOf(ACCESSES, params.get("a")),
    g: g === "none" ? "none" : /^\d+$/.test(g) ? Number(g) : "all",
    flat: params.has("flat"),
  };
}

export function filterQuery(filter: ListFilter): string {
  const params = new URLSearchParams();
  if (filter.q.trim()) params.set("q", filter.q);
  for (const key of ["s", "a", "g"] as const) if (filter[key] !== "all") params.set(key, String(filter[key]));
  if (filter.flat) params.set("flat", "1");
  return params.toString();
}

export function applyFilter(devices: readonly Device[], filter: ListFilter): Device[] {
  const list = filter.g === "none" ? devices.filter((d) => d.group_id === null) : devices;
  return filterDevices(list, { query: filter.q, state: filter.s, access: filter.a, groupId: typeof filter.g === "number" ? filter.g : "all" });
}

export function useListFilter() {
  const params = useSearchParams().toString();
  const [filter, setFilter] = useState(() => parseFilter(params));
  // A link to this page with other filters. The address is read directly: `params` can be one key stroke behind.
  useEffect(() => setFilter((now) => {
    const next = parseFilter(window.location.search);
    return filterQuery(next) === filterQuery(now) ? now : next;
  }), [params]);
  const set = useCallback((change: Partial<ListFilter>) => {
    const next = { ...filter, ...change };
    setFilter(next);
    const query = filterQuery(next);
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }, [filter]);
  const active = filter.q.trim() !== "" || filter.s !== "all" || filter.a !== "all" || filter.g !== "all";
  return { filter, set, active, clear: () => set(NO_FILTER) };
}
