"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { EVENT_FAMILIES, inKind } from "@/components/events/families";
import { api, errorText } from "@/lib/api";
import { describeEvent } from "@/lib/events";
import { useT } from "@/lib/i18n";
import type { Device, EventItem, Guest } from "@/lib/types";
import { useFormat } from "@/lib/use-format";
import { useDevices } from "@/lib/devices";
import { useFeatures } from "@/lib/features";
import { useResource } from "@/lib/use-resource";

const PAGE = 200;
/** Loaded on its own to fill the period; past this the user asks for more. */
const AUTO_MAX = 1000;
const REFRESH_MS = 30_000;
const DAY_MS = 86_400_000;
const MAC = /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i;

export type LogFilter = { query: string; kind: string; days: number };
export type LogDay = { label: string; events: EventItem[] };

/**
 * The log for a period. The API filters by exact type and MAC and pages by id: the rest (families, words, period) is
 * filtered here on what is loaded. "Load older" goes past the period.
 */
export function useEventLog({ query, kind, days }: LogFilter, timeZone: string) {
  const t = useT();
  const format = useFormat();
  const [events, setEvents] = useState<EventItem[]>();
  const [error, setError] = useState<string>();
  const [more, setMore] = useState(false);
  const [older, setOlder] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = useRef(0);

  const text = query.trim().toLowerCase();
  const mac = MAC.test(text) ? text.toUpperCase() : "";
  const type = kind && !EVENT_FAMILIES.some((f) => f.id === kind) ? kind : "";
  const isoDay = useMemo(() => {
    const day = new Intl.DateTimeFormat("sv-SE", { timeZone });
    return (at: number | string): string => day.format(new Date(at));
  }, [timeZone]);
  // Days compare as text ("2026-03-29"), so a day of 23 or 25 hours needs no care.
  const first = isoDay(Date.now() - (days - 1) * DAY_MS);
  const inPeriod = useCallback((e: EventItem) => isoDay(e.ts) >= first, [first, isoDay]);

  const page = useCallback((beforeId?: number) => {
    const params = new URLSearchParams({ limit: String(PAGE) });
    if (type) params.set("type", type);
    if (mac) params.set("mac", mac);
    if (beforeId) params.set("before_id", String(beforeId));
    return api.get<EventItem[]>(`/events?${params}`);
  }, [type, mac]);

  const load = useCallback(async () => {
    const mine = ++run.current;
    try {
      const all: EventItem[] = [];
      for (;;) {
        const next = await page(all.at(-1)?.id);
        if (mine !== run.current) return;
        all.push(...next);
        const full = next.length === PAGE;
        if (full && all.length < AUTO_MAX && inPeriod(all.at(-1)!)) continue;
        setMore(full);
        break;
      }
      setEvents(all);
      setOlder(false);
      setError(undefined);
    } catch (err) {
      if (mine === run.current) setError(errorText(err, t));
    }
  }, [page, inPeriod, t]);

  useEffect(() => {
    setEvents(undefined);
    void load();
    return () => { run.current++; };
  }, [load]);

  // New events come in on top; whoever has gone back in time keeps the pages already loaded.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const mine = run.current;
      page().then((fresh) => {
        if (mine !== run.current) return;
        setEvents((now) => (now ? [...fresh.filter((e) => e.id > (now[0]?.id ?? 0)), ...now] : now));
      }, () => {});
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [page]);

  async function loadOlder() {
    setOlder(true);
    // Events before the period may be loaded already: show those first.
    if (!events || (!older && events.some((e) => !inPeriod(e)))) return;
    const mine = run.current;
    setBusy(true);
    try {
      const next = await page(events.at(-1)?.id);
      if (mine !== run.current) return;
      setEvents([...events, ...next]);
      setMore(next.length === PAGE);
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  }

  const byMac = useKnownDevices();
  const shown = (events ?? []).filter((e) => {
    if (!inKind(e.type, kind) || (!older && !inPeriod(e))) return false;
    if (!text || mac) return true;
    return [e.mac, e.mac && byMac.get(e.mac)?.name, describeEvent(e, t, format)].some((v) => v?.toLowerCase().includes(text));
  }).sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts)); // written by several processes: ids can be slightly out of time order
  const hidden = !older && (events ?? []).some((e) => !inPeriod(e) && inKind(e.type, kind));

  const list: LogDay[] = [];
  let last = "";
  for (const event of shown) {
    const key = isoDay(event.ts);
    if (key !== last) list.push({ label: format.day(event.ts), events: [] });
    last = key;
    list.at(-1)!.events.push(event);
  }
  return { loading: events === undefined && !error, error, reload: load, days: list, count: shown.length, byMac, canLoadOlder: more || hidden, loadOlder: () => void loadOlder(), busy };
}

function useKnownDevices(): Map<string, Device> {
  const { devices } = useDevices();
  const { features } = useFeatures();
  const { data: guests } = useResource<Guest[]>(features?.guests?.enabled ? "/guests" : null);
  return useMemo(() => new Map([...devices, ...(guests ?? [])].filter((d) => d.mac).map((d) => [d.mac!, d as Device])), [devices, guests]);
}
