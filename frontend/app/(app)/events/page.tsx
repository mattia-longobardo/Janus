"use client";

import { Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { eventTone } from "@/components/event-tone";
import { Button, Card, EmptyState, Led, Notice, PageHeader, SkeletonRows, inputClass } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { EVENT_TYPES, describeEvent } from "@/lib/events";
import { groupByDay, timeOfDay } from "@/lib/event-days";
import { useSettings } from "@/lib/settings-context";
import type { EventItem } from "@/lib/types";

const PAGE = 50;

const TONE_LED = { bad: "bad", warn: "wait", good: "on", neutral: "off" } as const;

export default function EventsPage() {
  const { settings } = useSettings();
  const [type, setType] = useState("");
  const [mac, setMac] = useState("");
  const [events, setEvents] = useState<EventItem[]>([]);
  const [error, setError] = useState<string>();
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  // Keyset pagination: cursors[i] is the before_id of page i (undefined = newest). Filters start again at page 0.
  const [cursors, setCursors] = useState<(number | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);

  const query = useCallback(
    (beforeId?: number) => {
      const params = new URLSearchParams({ limit: String(PAGE) });
      if (type) params.set("type", type);
      if (mac.trim()) params.set("mac", mac.trim().toUpperCase());
      if (beforeId) params.set("before_id", String(beforeId));
      return `/events?${params}`;
    },
    [type, mac],
  );

  useEffect(() => {
    setCursors([undefined]);
    setPageIndex(0);
  }, [type, mac]);

  const cursor = cursors[pageIndex];
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(() => {
      api
        .get<EventItem[]>(query(cursor))
        .then((page) => {
          if (cancelled) return;
          setEvents(page);
          setMore(page.length === PAGE);
          setError(undefined);
        })
        .catch((err) => !cancelled && setError(errorText(err)))
        .finally(() => !cancelled && setLoading(false));
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, cursor]);

  function older() {
    const last = events.at(-1);
    if (!last) return;
    setCursors((list) => [...list.slice(0, pageIndex + 1), last.id]);
    setPageIndex(pageIndex + 1);
    window.scrollTo({ top: 0 });
  }

  function newer() {
    setPageIndex(Math.max(0, pageIndex - 1));
    window.scrollTo({ top: 0 });
  }

  const days = groupByDay(events, settings.timezone);

  return (
    <>
      <PageHeader title="Event log" subtitle="Everything Janus noticed or changed, newest first." />
      {error && <Notice tone="error">{error}</Notice>}
      <Card className="min-w-0 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-medium">Events</h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="sm:w-60">
              <span className="sr-only">Event type</span>
              <select className={inputClass} value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">All events</option>
                {EVENT_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex h-11 items-center gap-2 rounded-lg border border-line2 bg-card px-3 sm:w-72">
              <Search className="size-4 text-text2" aria-hidden />
              <span className="sr-only">MAC address</span>
              <input className="h-full w-full min-w-0 bg-transparent font-mono text-sm outline-none" placeholder="Filter by MAC" value={mac} onChange={(e) => setMac(e.target.value)} />
            </label>
          </div>
        </div>
        {loading && events.length === 0 ? (
          <SkeletonRows rows={10} label="Loading events" />
        ) : events.length === 0 ? (
          <EmptyState title="No events match">Change the event type or clear the MAC filter.</EmptyState>
        ) : (
          days.map((day) => (
            <section key={day.key} aria-labelledby={`day-${day.key}`}>
              <h3 id={`day-${day.key}`} className="sticky top-14 z-10 border-b border-line bg-card2 px-5 py-1.5 text-[13px] font-medium text-text2 lg:top-0">
                {day.label}
              </h3>
              <ol className="flex flex-col">
                {day.events.map((event) => (
                  <li
                    key={event.id}
                    className="grid grid-cols-[52px_8px_minmax(0,1fr)] items-start gap-x-3 gap-y-1 border-b border-line px-5 py-2.5 last:border-0 sm:grid-cols-[64px_8px_minmax(0,1fr)_auto]"
                  >
                    <time dateTime={event.ts} className="whitespace-nowrap pt-px font-mono text-xs text-text2">
                      {timeOfDay(event.ts, settings.timezone, settings.time_format)}
                    </time>
                    <Led state={TONE_LED[eventTone(event.type)]} className="mt-1.5" />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-sm text-text">{describeEvent(event)}</span>
                      <span className="font-mono text-xs text-text2">{event.type}</span>
                    </span>
                    {event.mac ? (
                      <button
                        type="button"
                        title="Show only this device"
                        onClick={() => setMac(event.mac ?? "")}
                        className="col-start-3 inline-flex min-h-6 items-center justify-self-start rounded px-1 font-mono text-xs text-text2 underline-offset-4 hover:text-text hover:underline sm:col-start-auto sm:justify-self-end"
                      >
                        {event.mac}
                      </button>
                    ) : (
                      <span className="hidden sm:block" />
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ))
        )}
        {(pageIndex > 0 || more) && (
          <nav aria-label="Event pages" className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-text2">
            <span>Page {pageIndex + 1}</span>
            <span className="flex gap-2">
              <Button className="h-9" disabled={pageIndex === 0} onClick={newer}>
                Newer
              </Button>
              <Button className="h-9" disabled={!more} onClick={older}>
                Older events
              </Button>
            </span>
          </nav>
        )}
      </Card>
    </>
  );
}
