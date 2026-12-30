"use client";

import { describeEvent } from "@/lib/events";
import { formatDateTime } from "@/lib/format";
import { useSettings } from "@/lib/settings-context";
import type { EventItem } from "@/lib/types";

export function EventList({ events }: { events: EventItem[] }) {
  const { settings } = useSettings();
  if (events.length === 0) return <p className="text-sm text-muted">No events yet.</p>;
  return (
    <ol className="flex flex-col">
      {events.map((event) => (
        <li key={event.id} className="grid grid-cols-[minmax(84px,auto)_minmax(0,1fr)] gap-3 border-b border-line py-2.5 last:border-0">
          <span className="whitespace-nowrap font-mono text-xs text-text2">{formatDateTime(event.ts, settings.timezone, settings.time_format)}</span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm text-text2">{describeEvent(event)}</span>
            {event.mac && <span className="font-mono text-xs text-text2">{event.mac}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
