"use client";

import Link from "next/link";
import { useMemo } from "react";

import { adviceList, isRisky } from "@/components/devices/advice";
import { lastDay, PRESENCE_DAYS, presenceDays, seenPercent, type Cell, type PresenceDay } from "@/components/devices/presence";
import type { Security } from "@/components/devices/use-device";
import { WeekPicture } from "@/components/hours-editor";
import { HoursTag, useHoursText } from "@/components/hours";
import { colorProps } from "@/lib/colors";
import { useT, type T } from "@/lib/i18n";
import { issueText } from "@/lib/issues";
import { useSettings } from "@/lib/settings-context";
import type { Device, Group, Presence } from "@/lib/types";
import { useFormat } from "@/lib/use-format";
import { useResource } from "@/lib/use-resource";

/** What is wrong and what to do, ready to draw. `bad`: something needs a decision. */
export function useTodo(device: Device, security: Security) {
  const t = useT();
  const reasons = device.issues.map((i) => issueText(i, t));
  if (device.access === "blocked") reasons.unshift(t("devices.isBlocked"));
  const known = security.data !== undefined;
  return {
    bad: device.access === "blocked" || device.issues.some((i) => i.severity === "critical") || security.services.some((s) => isRisky(s) && s.risk === "high"),
    reasons,
    tips: known ? adviceList(device, security.services, security.scanWindow, t) : [],
  };
}
export type Todo = ReturnType<typeof useTodo>;

export function TodoText({ todo }: { todo: Todo }) {
  return (
    <>
      {todo.reasons.map((r) => <p key={r} className="wrap">{r}</p>)}
      {todo.tips.length > 0 && <ul className="tips">{todo.tips.map((tip) => <li key={tip.text} className={tip.bad ? "is-bad" : undefined}>{tip.text}</li>)}</ul>}
    </>
  );
}

/** The access hours the device gets from its group. */
export function HoursBlock({ device, group, title = true }: { device: Device; group: Group; title?: boolean }) {
  const t = useT();
  const text = useHoursText();
  if (!group.access_hours) return null;
  return (
    <div className="blk" {...colorProps(group.color)}>
      {title && <div className="acts2"><h3>{t("hours.title")}</h3><span className="sp" /><HoursTag hours={device.hours} /></div>}
      {device.access === "blocked" ? <p>{t("devices.hoursBlocked")}</p> : device.hours && <p suppressHydrationWarning>{text(device.hours)}</p>}
      <WeekPicture schedule={group.access_hours} />
      {title && <div className="acts2"><small>{t("devices.hoursFrom", { group: group.name })}</small><span className="sp" /><Link className="xb" href={`/groups?edit=${group.id}`}>{t("devices.hoursInGroup")}</Link></div>}
    </div>
  );
}

/** Last port scan and when the next one can run. */
export function useScanText(device: Device, group: Group | undefined, scanWindow: { start: string; end: string }): string {
  const t = useT();
  const format = useFormat();
  return [
    device.last_scan_at && t("devices.lastScan", { when: format.when(device.last_scan_at) }),
    group?.scan_enabled ? t("devices.scanEvery", { n: group.scan_interval_hours, group: group.name, ...scanWindow }) : t("devices.scanManual"),
  ].filter(Boolean).join(" ");
}

export function usePresence(device: Pick<Device, "id">) {
  const { timezone } = useSettings().settings;
  const { data, error } = useResource<Presence>(`/devices/${device.id}/presence?hours=${PRESENCE_DAYS * 24}`, { refreshMs: 60_000 });
  return { data, error, days: useMemo(() => (data ? presenceDays(data, timezone) : []), [data, timezone]) };
}

const Cells = ({ cells }: { cells: readonly Cell[] }) => <>{cells.map((c, i) => <i key={i} data-s={c} />)}</>;

/** 7 rows of 24 hours, today last. */
export function PresenceWeek({ days }: { days: readonly PresenceDay[] }) {
  const t = useT();
  const names = useFormat().days("short");
  return (
    <div className="pres" role="img" aria-label={`${t("devices.presence7Alt", { n: PRESENCE_DAYS })}. ${shareText(days, t)}`}>
      {days.map((d) => [<span key={d.date}>{names[d.weekday]}</span>, <Cells key={`${d.date}c`} cells={d.cells} />])}
    </div>
  );
}

export function PresenceStrip({ presence }: { presence: Presence }) {
  const t = useT();
  return <div className="strip" role="img" aria-label={t("devices.presence24Alt")}><Cells cells={lastDay(presence)} /></div>;
}

export function shareText(days: readonly PresenceDay[], t: T): string {
  const pct = seenPercent(days);
  return pct ? t("devices.presenceShare", { pct }) : t("devices.presenceNone");
}
