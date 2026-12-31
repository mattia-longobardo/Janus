"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { EVENT_FAMILIES, familyOf } from "@/components/events/families";
import { useEventLog, type LogDay } from "@/components/events/use-event-log";
import { Icon } from "@/components/icons";
import { GroupBadge } from "@/components/device-row";
import { Btn, SearchBox, Segmented, Status, Tag } from "@/components/kit/basics";
import { DesktopPage, PhonePage } from "@/components/kit/page";
import { EmptyState, ErrorState, Skeleton } from "@/components/kit/states";
import { useDevices } from "@/lib/devices";
import { describeEvent, eventState, eventTypeLabel } from "@/lib/events";
import { useT } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";
import { useSettings } from "@/lib/settings-context";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

const PERIODS = ["1", "7", "30"] as const;
type Period = (typeof PERIODS)[number];

/** Filters live in the address (?q ?t ?p), so a filtered log can be linked and reloaded. */
function useFilters() {
  const q = useSearchParams();
  const [filters, set] = useState(() => {
    const p = q.get("p") as Period;
    return { q: q.get("q") ?? "", t: q.get("t") ?? "", p: PERIODS.includes(p) ? p : ("7" as Period) };
  });
  const update = (change: Partial<typeof filters>) => {
    const next = { ...filters, ...change };
    set(next);
    const url = new URL(location.href);
    for (const [key, value] of [["q", next.q], ["t", next.t], ["p", next.p === "7" ? "" : next.p]]) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(null, "", url);
  };
  return { ...filters, update };
}

export function EventsPage() {
  const t = useT();
  const phone = usePhone();
  const { settings } = useSettings();
  const { q, t: kind, p, update } = useFilters();
  const log = useEventLog({ query: q, kind, days: Number(p) }, settings.timezone);
  const search = <SearchBox value={q} onChange={(value) => update({ q: value })} label={t("events.search")} placeholder={t("events.placeholder")} />;
  const period = <Segmented label={t("events.period")} value={p} options={PERIODS.map((v) => ({ value: v, label: t(`events.period.${v}`) }))} onChange={(v) => update({ p: v })} />;

  const older = log.canLoadOlder && <div className="older"><Btn busy={log.busy} onClick={log.loadOlder}>{t("events.older")}</Btn></div>;
  let body;
  if (log.loading) body = <Skeleton rows={8} />;
  else if (log.error && !log.count) body = <ErrorState title={t("events.errorTitle")} text={t("events.errorText", { reason: log.error })} onRetry={() => void log.reload()} />;
  else if (!log.count) {
    body = (
      <>
        <EmptyState icon="search" title={t("events.emptyTitle")} text={t("events.emptyText")}>
          {(q || kind) && <Btn onClick={() => update({ q: "", t: "" })}>{t("events.clear")}</Btn>}
        </EmptyState>
        {older}
      </>
    );
  } else body = null;

  if (phone) {
    return (
      <PhonePage title={t("shell.events")} back={{ href: "/more", label: t("shell.more") }}>
        {search}
        <div className="chips" role="group" aria-label={t("events.kind")}>
          {[{ id: "", label: t("common.all") }, ...EVENT_FAMILIES.map((f) => ({ id: f.id as string, label: t(f.label) }))].map((f) => (
            <button key={f.id} type="button" className="chip" aria-pressed={kind === f.id} onClick={() => update({ t: f.id })}>{f.label}</button>
          ))}
        </div>
        <div className="log-p">{period}</div>
        {body ? <div className="log-s">{body}</div> : <><PhoneLog days={log.days} byMac={log.byMac} />{older}</>}
      </PhonePage>
    );
  }
  return (
    <DesktopPage title={t("shell.events")} description={t("events.lead")}>
      <div className="bar">
        {search}
        <select className="input" aria-label={t("events.kind")} value={kind} onChange={(e) => update({ t: e.target.value })}>
          <option value="">{t("events.everyKind")}</option>
          {EVENT_FAMILIES.map((f) => (
            <optgroup key={f.id} label={t(f.label)}>
              {f.types.length > 1 && <option value={f.id}>{t("events.allOf", { family: t(f.label) })}</option>}
              {f.types.map((type) => <option key={type} value={type}>{eventTypeLabel(type, t)}</option>)}
            </optgroup>
          ))}
        </select>
        {period}
        <span className="count" aria-live="polite">{!log.loading && !log.error && t("events.count", { n: log.count })}</span>
      </div>
      <div className="tw">{body ?? <><DesktopLog days={log.days} byMac={log.byMac} onMac={(mac) => update({ q: mac })} />{older}</>}</div>
    </DesktopPage>
  );
}

function DesktopLog({ days, byMac, onMac }: { days: LogDay[]; byMac: Map<string, Device>; onMac: (mac: string) => void }) {
  const t = useT();
  const format = useFormat();
  const { look } = useDevices();
  return (
    <table className="dt log">
      <caption className="vh">{t("events.caption")}</caption>
      <thead><tr><th scope="col">{t("events.time")}</th><th scope="col">{t("events.kind")}</th><th scope="col">{t("events.device")}</th><th scope="col">{t("events.what")}</th></tr></thead>
      {days.map((day) => (
        <tbody key={day.label}>
          <tr className="gh"><th scope="rowgroup" colSpan={4}>{day.label}</th></tr>
          {day.events.map((e) => {
            const device = e.mac ? byMac.get(e.mac) : undefined;
            const state = eventState(e.type);
            const family = familyOf(e.type);
            return (
              <tr key={e.id} className="r">
                <td className="num">{format.time(e.ts)}</td>
                <td><Tag tone={state === "down" || state === "wait" ? (state === "down" ? "down" : "warn") : undefined}>{family ? t(family.label) : e.type}</Tag></td>
                <td>
                  {device ? <Link className="nm" href={`/devices/${device.id}`}><GroupBadge look={look(device)} />{device.name || t("common.unnamed")}</Link>
                    : e.mac ? <button type="button" className="mac num" aria-label={t("events.onlyThis", { mac: e.mac })} onClick={() => onMac(e.mac!)}>{e.mac}</button>
                    : <span className="muted">Janus</span>}
                </td>
                <td className="what">{describeEvent(e, t, format)}</td>
              </tr>
            );
          })}
        </tbody>
      ))}
    </table>
  );
}

function PhoneLog({ days, byMac }: { days: LogDay[]; byMac: Map<string, Device> }) {
  const t = useT();
  const format = useFormat();
  return days.map((day) => (
    <section key={day.label}>
      <h2 className="gh">{day.label}</h2>
      <ul className="list">
        {day.events.map((e) => {
          const device = e.mac ? byMac.get(e.mac) : undefined;
          const family = familyOf(e.type);
          const inner = (
            <span className="row__b">
              <span className="row__m"><span className="num">{format.time(e.ts)}</span> · {family ? t(family.label) : e.type}{device ? ` · ${device.name}` : e.mac ? <> · <span className="num">{e.mac}</span></> : null}</span>
              <span className="row__t row__t--wrap"><Status state={eventState(e.type)}>{describeEvent(e, t, format)}</Status></span>
            </span>
          );
          return <li key={e.id}>{device ? <Link className="row" href={`/devices/${device.id}`}>{inner}<Icon name="chevron" className="chev" /></Link> : <div className="row row--still">{inner}</div>}</li>;
        })}
      </ul>
    </section>
  ));
}
