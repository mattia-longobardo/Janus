"use client";

import clsx from "clsx";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import { GroupEditor } from "@/components/groups/group-editor";
import { GuestEditor } from "@/components/groups/guest-editor";
import { useRuleText, type GroupsData } from "@/components/groups/use-groups-page";
import { HoursTag } from "@/components/hours";
import { GroupBadge } from "@/components/device-row";
import { Icon } from "@/components/icons";
import { LinkBtn } from "@/components/kit/basics";
import { DesktopPage } from "@/components/kit/page";
import { EmptyState, ErrorState, Note, Skeleton } from "@/components/kit/states";
import { useCanEdit } from "@/lib/can-edit";
import { useT } from "@/lib/i18n";
import { rangeLabel } from "@/lib/ipplan";
import { groupLook, type Look } from "@/lib/look";
import { useShell } from "@/lib/shell-context";
import type { Hours, Schedule } from "@/lib/types";
import { useScheduleText } from "@/lib/use-schedule";

export function HoursCell({ schedule, hours }: { schedule: Schedule | undefined; hours: Hours | null | undefined }) {
  const t = useT();
  const { slot } = useScheduleText();
  return (
    <span className="hcell">
      {schedule?.length ? schedule.map((s, i) => <span className="num" key={i}>{slot(s)}</span>) : <span className="muted">{t("hours.always")}</span>}
      <HoursTag hours={hours} of="group" />
    </span>
  );
}

/** One group per row with its rules, the guests and the quarantine below; `?edit=<id>|guests|new` opens the editor next to it. */
export function GroupsDesktop({ data }: { data: GroupsData }) {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const canEdit = useCanEdit();
  const pending = useShell().counts?.pending;
  const { groups, guests, quarantine } = data;
  const edit = params.get("edit") ?? params.get("id");
  const group = groups.find((g) => String(g.id) === edit);
  const open = edit === "new" || Boolean(group) || (edit === "guests" && guests !== null);
  const close = () => router.push("/groups", { scroll: false });
  const cols = 8;

  return (
    <DesktopPage
      title={t("groups.title")}
      count={data.loaded ? groups.length : undefined}
      description={t("groups.lead")}
      actions={canEdit ? <LinkBtn kind="primary" href="/groups?edit=new">{t("groups.new")}</LinkBtn> : undefined}
    >
      <GroupNotes data={data} className="gnotes" />
      {!data.loaded ? (data.error ? <ErrorState title={t("groups.loadErrorTitle")} text={data.error} onRetry={data.reload} /> : <Skeleton rows={6} />) : (
        <div className={clsx("layout2", open ? "is-ed layout2--ed" : "layout2--one")}>
          <div className="tw">
            <table className="dt">
              <caption className="vh">{t("groups.title")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("common.group")}</th><th scope="col" className="ra">{t("groups.devices")}</th><th scope="col">{t("groups.range")}</th><th scope="col">{t("groups.startingAccess")}</th>
                  <th scope="col">{t("hours.title")}</th><th scope="col" className="xh">{t("groups.offline")}</th><th scope="col" className="xh">{t("groups.scan")}</th><th scope="col"><span className="vh">{t("groups.actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => {
                  const used = data.usage(g.range_start, g.range_end);
                  return (
                    <Row
                      key={g.id} id={String(g.id)} selected={g.id === group?.id} look={groupLook(g)} name={g.name} href={`/devices?g=${g.id}`} count={`${data.onlineIn(g)}/${g.device_count}`}
                      range={<>{rangeLabel(g.range_start, g.range_end)} <span className="muted">({t("groups.usedOf", { used: used.used, size: used.total })})</span></>}
                      access={t(`common.access.${g.default_access}`)} hours={<HoursCell schedule={g.access_hours} hours={g.hours} />} rules={<RuleCells group={g} />}
                    />
                  );
                })}
                {!groups.length && <tr><td colSpan={cols}><EmptyState icon="groups" title={t("groups.emptyTitle")} text={t("groups.emptyText")} /></td></tr>}
                {(guests || quarantine) && <tr className="gh"><td colSpan={cols}>{t("groups.special")}</td></tr>}
                {guests && (
                  <Row
                    id="guests" selected={edit === "guests"} look={guests.look} name={t("common.guests")} href="/guests" count={`${guests.online}/${guests.list.length}`}
                    range={guests.pool ? <GuestRange data={data} /> : <span className="muted">{t("groups.noPool")}</span>}
                    access={t("common.access.guest")} hours={<HoursCell schedule={guests.settings?.access_hours} hours={guests.settings?.hours} />}
                    rules={<><td className="xh muted">—</td><td className="xh muted">—</td></>}
                  />
                )}
                {quarantine && (
                  <tr className="r">
                    <td><span className="nm"><span className="gi" data-g="wait" aria-hidden="true"><Icon name="clock" /></span>{t("common.quarantine")}</span></td>
                    <td className="ra num">{pending ?? ""}</td>
                    <td className="num">{rangeLabel(quarantine.start, quarantine.end)}</td>
                    <td>{t("common.access.pending")}</td>
                    <td className="muted wrap">{t("groups.wholeNetwork")}</td><td className="xh" /><td className="xh" />
                    <td className="ra"><LinkBtn kind="ghost" className="btn--row" href="/settings#network">{t("groups.inSettings")}</LinkBtn></td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {open && (edit === "guests" && guests
            ? <GuestEditor data={guests} usage={guests.pool ? data.usage(guests.pool.start, guests.pool.end) : null} onClose={close} />
            : <GroupEditor key={edit} group={group} usage={data.usage} onClose={close} />)}
        </div>
      )}
    </DesktopPage>
  );
}

function GuestRange({ data }: { data: GroupsData }) {
  const t = useT();
  const pool = data.guests!.pool!;
  const used = data.usage(pool.start, pool.end);
  return <>{rangeLabel(pool.start, pool.end)} <span className="muted">({t("groups.usedOf", { used: used.used, size: used.total })})</span></>;
}

function RuleCells({ group }: { group: GroupsData["groups"][number] }) {
  const text = useRuleText();
  return (
    <>
      <td className={clsx("xh", !group.offline_alert_hours && "muted")}>{text.offline(group)}</td>
      <td className={clsx("xh", !group.scan_enabled && "muted")}>{text.scan(group)}</td>
    </>
  );
}

function Row({ id, selected, look, name, href, count, range, access, hours, rules }: {
  id: string; selected: boolean; look: Look; name: string; href: string; count: string; range: ReactNode; access: string; hours: ReactNode; rules: ReactNode;
}) {
  const t = useT();
  return (
    <tr className={clsx("r", selected && "is-sel")}>
      <td><Link className="nm" href={href}><GroupBadge look={look} />{name}</Link></td>
      <td className="ra num">{count}</td>
      <td className="num">{range}</td>
      <td>{access}</td>
      <td>{hours}</td>
      {rules}
      <td className="ra">
        <Link className="btn btn--quiet btn--sq btn--row" href={`/groups?edit=${id}`} scroll={false} aria-label={t("groups.editNamed", { name })} aria-current={selected || undefined}>{t("common.edit")}</Link>
      </td>
    </tr>
  );
}

/** Warnings about every group: hours nobody applies, port scans off everywhere. */
export function GroupNotes({ data, className }: { data: GroupsData; className?: string }) {
  const t = useT();
  if (!data.scansOff && !(data.notApplied && data.provider)) return null;
  return (
    <div className={className}>
      {data.notApplied > 0 && data.provider && <Note tone="warn"><b>{t("groups.hoursNotApplied", { n: data.notApplied, provider: data.provider })}</b> {t("groups.hoursNotAppliedText")}</Note>}
      {data.scansOff && <Note><b>{t("groups.scansOff")}</b> {t("groups.scansOffText")}</Note>}
    </div>
  );
}
