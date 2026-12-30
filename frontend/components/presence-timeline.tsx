"use client";

import { useState } from "react";

import { inputClass } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { useSettings } from "@/lib/settings-context";
import type { Presence } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

const PERIODS = [
  { hours: 24, label: "Last 24 h" },
  { hours: 72, label: "Last 3 days" },
  { hours: 168, label: "Last 7 days" },
];
// A lone sighting is a moment, not a period: draw it at least this wide (share of the bar) so it stays visible.
const MIN_WIDTH = 0.004;

export type Segment = { left: number; width: number; start: string; end: string };

/** Periods as shares (0-1) of the bar, plus the share of the range the device was seen. */
export function layout(presence: Presence): { segments: Segment[]; share: number } {
  const from = Date.parse(presence.start);
  const span = Math.max(1, Date.parse(presence.end) - from);
  let seen = 0;
  const segments = presence.periods.map((p) => {
    const left = Math.min(1, Math.max(0, (Date.parse(p.start) - from) / span));
    const width = Math.max(0, (Date.parse(p.end) - Date.parse(p.start)) / span);
    seen += width;
    return { left, width: Math.min(1 - left, Math.max(MIN_WIDTH, width)), start: p.start, end: p.end };
  });
  return { segments, share: Math.min(1, seen) };
}

/** When the device was on the network over the chosen range (`GET /api/devices/{id}/presence`). */
export function PresenceTimeline({ deviceId }: { deviceId: string }) {
  const { settings } = useSettings();
  const [hours, setHours] = useState(24);
  const res = useResource<Presence>(`/devices/${deviceId}/presence?hours=${hours}`, { refreshMs: 60_000 });
  const fmt = (iso: string) => formatDateTime(iso, settings.timezone, settings.time_format);
  const view = res.data ? layout(res.data) : null;
  return (
    <section className="rounded-[14px] border border-line bg-card px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[19px] font-bold">Presence</h2>
        <select aria-label="Presence period" className={`${inputClass.replace("w-full ", "")} w-40`} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
          {PERIODS.map((p) => (
            <option key={p.hours} value={p.hours}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      {res.error && <p className="mt-3 text-sm text-bad">{res.error}</p>}
      {res.data && view && (
        <>
          <p className="mt-3 font-mono text-xs text-faint">
            {view.segments.length === 0 ? "not seen in this period" : `seen ${Math.round(view.share * 100)}% of the time · ${view.segments.length} ${view.segments.length === 1 ? "period" : "periods"}`}
          </p>
          <div className="relative mt-2 h-6 overflow-hidden rounded-md border border-line bg-row" role="img" aria-label={`Presence from ${fmt(res.data.start)} to ${fmt(res.data.end)}`}>
            {view.segments.map((s) => (
              <span
                key={s.start}
                data-testid="presence-period"
                title={`${fmt(s.start)} – ${fmt(s.end)}`}
                className="absolute inset-y-0 bg-ok"
                style={{ left: `${s.left * 100}%`, width: `${s.width * 100}%` }}
              />
            ))}
          </div>
          <div className="mt-1 flex justify-between font-mono text-[11px] text-faint">
            <span>{fmt(res.data.start)}</span>
            <span>{fmt(res.data.end)}</span>
          </div>
        </>
      )}
    </section>
  );
}
