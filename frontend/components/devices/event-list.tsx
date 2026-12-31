"use client";

import { usePhone } from "@/lib/layout";
import { useT } from "@/lib/i18n";
import { describeEvent, eventState } from "@/lib/events";
import type { EventItem } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

/** Events of one device, newest first. */
export function EventList({ events, error, empty }: { events: EventItem[] | undefined; error?: string; empty: string }) {
  const t = useT();
  const format = useFormat();
  const phone = usePhone();
  if (!events?.length) return <p className={phone ? "list pad" : "card__b"}>{events ? empty : error ?? t("common.loading")}</p>;
  return (
    <ol className={phone ? "list ev-long" : "ev ev-long"}>
      {events.map((e) => (
        <li key={e.id} className={phone ? "ev" : undefined} data-s={eventState(e.type)}>
          <time className="num" dateTime={e.ts}>{format.dateTime(e.ts)}</time>
          <span>{describeEvent(e, t, format)}</span>
        </li>
      ))}
    </ol>
  );
}
