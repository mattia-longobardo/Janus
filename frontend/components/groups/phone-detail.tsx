"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { useCloseGaps, useDeleteGroup } from "@/components/groups/close-gaps";
import { guestDraft, MAX_GUEST_HOURS, MAX_SCAN_HOURS, type GroupBody } from "@/components/groups/draft";
import { PhoneHours } from "@/components/groups/phone-hours";
import { HoursSheet, LookSheet, NameSheet, RangeSheet, type SaveResult } from "@/components/groups/phone-sheets";
import { useRuleText, type GroupsData, type GuestsData } from "@/components/groups/use-groups-page";
import { useSaveGuests } from "@/components/groups/use-save";
import { GroupBadge } from "@/components/device-row";
import { HoursTag, useHoursText } from "@/components/hours";
import { WeekPicture } from "@/components/hours-editor";
import { Icon, isGroupIcon } from "@/components/icons";
import { useDialogs } from "@/components/kit/dialogs";
import { NavRow, PhonePage, Section } from "@/components/kit/page";
import { ErrorState, Skeleton } from "@/components/kit/states";
import { api, errorText } from "@/lib/api";
import { useCanEdit } from "@/lib/can-edit";
import { colorProps } from "@/lib/colors";
import { useFeatures } from "@/lib/features";
import { useI18n, useT } from "@/lib/i18n";
import { rangeLabel } from "@/lib/ipplan";
import { groupLook, type Look } from "@/lib/look";
import { lanOnlyAllowed } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import type { Access, Group, GuestSettings, Hours, Schedule } from "@/lib/types";
import { useScheduleText } from "@/lib/use-schedule";

/** A rule: its name, its value, and the sheet that changes it. */
function RuleRow({ name, value, sub, lead, onClick }: { name: string; value: ReactNode; sub?: string; lead?: ReactNode; onClick: () => void }) {
  const canEdit = useCanEdit();
  return (
    <li>
      <button type="button" className="row" aria-haspopup="dialog" disabled={!canEdit} onClick={onClick}>
        {lead}
        <span className="row__b"><span className="row__m">{name}</span><span className="row__t">{value}</span>{sub && <span className="row__sub">{sub}</span>}</span>
        <Icon name="chevron" className="chev" />
      </button>
    </li>
  );
}

function HoursSection({ href, schedule, hours, color }: { href: string; schedule: Schedule | undefined; hours: Hours | null | undefined; color: string }) {
  const t = useT();
  const { slot } = useScheduleText();
  const text = useHoursText();
  return (
    <Section title={t("hours.title")} action={<HoursTag hours={hours} of="group" />} foot={hours && <span suppressHydrationWarning>{text(hours)}</span>}>
      <ul className="list">
        <NavRow href={href} title={schedule?.length ? <span className="lines">{schedule.map((s, i) => <span key={i}>{slot(s)}</span>)}</span> : t("groups.always")} />
        {schedule?.length ? <li className="pad" {...colorProps(color)}><WeekPicture schedule={schedule} /></li> : null}
      </ul>
    </Section>
  );
}

function useSub(count: number, range: string | null, used: { used: number; total: number } | null) {
  const { t, rich } = useI18n();
  return (
    <>
      {rich("common.devices", { n: <span className="num">{count}</span> }, count)}
      {range && used ? <> · <span className="num">{range}</span> ({t("groups.usedOfInUse", { used: used.used, size: used.total })})</> : <> · {t("groups.noPool")}</>}
    </>
  );
}

type Open = "offline" | "scan" | "auto" | "idle" | "range" | "name" | "look" | null;
const iconKey = (look: Look) => (isGroupIcon(look.icon) ? look.icon : "device");

export function PhoneGroup({ group, data, hours }: { group: Group; data: GroupsData; hours: boolean }) {
  const t = useT();
  const router = useRouter();
  const canEdit = useCanEdit();
  const { pick, toast } = useDialogs();
  const { features } = useFeatures();
  const { settings } = useSettings();
  const text = useRuleText();
  const gaps = useCloseGaps();
  const remove = useDeleteGroup();
  const [open, setOpen] = useState<Open>(null);
  const range = rangeLabel(group.range_start, group.range_end);
  const sub = useSub(group.device_count, range, data.usage(group.range_start, group.range_end));
  const href = `/groups?edit=${group.id}`;

  /** Saves at once; Undo puts the old values back. */
  async function save(patch: Partial<GroupBody>): Promise<SaveResult> {
    try {
      await api.patch(`/groups/${group.id}`, patch);
    } catch (err) {
      return { text: errorText(err, t) };
    }
    const before = Object.fromEntries(Object.keys(patch).map((k) => [k, group[k as keyof GroupBody] ?? null]));
    toast(t("common.saved"), () => void api.patch(`/groups/${group.id}`, before).catch((err) => toast(t("common.changeFailed", { reason: errorText(err, t) }))));
    return null;
  }

  async function pickAccess() {
    const lanOnly = lanOnlyAllowed(features) || group.default_access === "lan_only";
    const options = (["authorized", ...(lanOnly ? ["lan_only"] : [])] as Access[]).map((a) => ({ value: a, label: t(`common.access.${a}`), small: t(`common.accessHint.${a as "authorized" | "lan_only"}`) }));
    const chosen = await pick(t("groups.startingAccess"), options, group.default_access);
    if (!chosen || chosen === group.default_access) return;
    const failed = await save({ default_access: chosen as Access });
    if (failed) toast(t("common.changeFailed", { reason: failed.text }));
  }

  if (hours) {
    return <PhoneHours of="groups" name={group.name} back={href} saved={group.access_hours} hours={group.hours} color={group.color} onSave={async (access_hours) => (await save({ access_hours }))?.text ?? null} />;
  }
  const look = groupLook(group);
  const close = () => setOpen(null);
  return (
    <PhonePage title={group.name} back={{ href: "/groups", label: t("groups.title") }} sub={sub}>
      <HoursSection href={`${href}&v=hours`} schedule={group.access_hours} hours={group.hours} color={group.color} />
      <Section title={t("groups.rules")}>
        <ul className="list">
          <RuleRow name={t("groups.startingAccess")} value={t(`common.access.${group.default_access}`)} sub={t("groups.startingAccessHint")} onClick={() => void pickAccess()} />
          <RuleRow name={t("groups.offline")} value={text.offline(group)} onClick={() => setOpen("offline")} />
          <RuleRow name={t("groups.scan")} value={text.scan(group)} sub={group.scan_enabled ? t("groups.scanWindow", settings.scan_window) : undefined} onClick={() => setOpen("scan")} />
        </ul>
      </Section>
      <Section title={t("groups.addresses")}>
        <ul className="list">
          <NavRow href={`/devices?g=${group.id}`} title={t("groups.devices")} meta={<span className="num">{t("groups.onlineOf", { on: data.onlineIn(group), total: group.device_count })}</span>} />
          <RuleRow name={t("groups.range")} value={<span className="num">{group.range_start}–{group.range_end}</span>} onClick={() => setOpen("range")} />
          <NavRow href={`/ip-plan?g=${group.id}`} title={t("groups.seePlan")} />
          {canEdit && group.device_count > 0 && <NavRow onClick={() => void gaps.run(group)} title={t("groups.gaps")} meta={t("groups.gapsHint")} />}
        </ul>
      </Section>
      <Section title={t("groups.appearance")}>
        <ul className="list">
          <RuleRow name={t("groups.name")} value={group.name} onClick={() => setOpen("name")} />
          <RuleRow name={t("groups.look")} value={t(`groups.icon.${iconKey(look)}`)} lead={<GroupBadge look={look} />} onClick={() => setOpen("look")} />
        </ul>
      </Section>
      <Section foot={group.device_count ? t("groups.moveFirst", { n: group.device_count }) : t("groups.isEmpty")}>
        <ul className="list"><li><button type="button" className="row row--danger" disabled={!canEdit || group.device_count > 0} onClick={() => void remove(group).then((ok) => ok && router.replace("/groups"))}>{t("groups.delete")}</button></li></ul>
      </Section>
      {open === "offline" && <HoursSheet title={t("groups.offline")} label={t("groups.offlineSwitch")} value={group.offline_alert_hours} fallback={24} onSave={(h) => save({ offline_alert_hours: h })} onClose={close} />}
      {open === "scan" && (
        <HoursSheet
          title={t("groups.scan")} label={t("groups.scanSwitch")} value={group.scan_enabled ? group.scan_interval_hours : null} fallback={group.scan_interval_hours} max={MAX_SCAN_HOURS} hint={t("groups.scanHint")}
          onSave={(h) => save(h === null ? { scan_enabled: false } : { scan_enabled: true, scan_interval_hours: h })} onClose={close}
        />
      )}
      {open === "range" && <RangeSheet title={t("groups.range")} start={group.range_start} end={group.range_end} note={t("groups.rangeStay")} onSave={(range_start, range_end) => save({ range_start, range_end })} onClose={close} />}
      {open === "name" && <NameSheet value={group.name} onSave={(name) => save({ name })} onClose={close} />}
      {open === "look" && <LookSheet color={group.color} icon={group.icon} onSave={(color, icon) => save({ color, icon })} onClose={close} />}
    </PhonePage>
  );
}

export function PhoneGuests({ guests, data, hours }: { guests: GuestsData; data: GroupsData; hours: boolean }) {
  const t = useT();
  const { toast } = useDialogs();
  const { settings } = useSettings();
  const text = useRuleText();
  const saveGuests = useSaveGuests();
  const [open, setOpen] = useState<Open>(null);
  const { pool, settings: saved } = guests;
  const name = t("common.guests");
  const sub = useSub(guests.list.length, pool && rangeLabel(pool.start, pool.end), pool && data.usage(pool.start, pool.end));
  const back = { href: "/groups", label: t("groups.title") };
  if (!saved) {
    return (
      <PhonePage title={name} back={back}>
        <Section>{guests.error ? <ErrorState title={t("groups.guestsError")} text={guests.error} onRetry={guests.reload} /> : <Skeleton rows={5} />}</Section>
      </PhonePage>
    );
  }

  async function save(patch: Partial<GuestSettings>): Promise<SaveResult> {
    const before = Object.fromEntries(Object.keys(patch).map((k) => [k, saved![k as keyof GuestSettings] ?? null]));
    try {
      await api.put("/guests/settings", patch);
    } catch (err) {
      return { text: errorText(err, t) };
    }
    toast(t("common.saved"), () => void api.put("/guests/settings", before).catch((err) => toast(t("common.changeFailed", { reason: errorText(err, t) }))));
    return null;
  }
  async function savePool(start: string, end: string): Promise<SaveResult> {
    const failed = await saveGuests({ ...guestDraft(saved!, settings.network), start, end }, saved!);
    if (!failed) toast(t("common.saved"));
    return failed;
  }

  const href = "/groups?edit=guests";
  if (hours) return <PhoneHours of="guests" name={name} back={href} saved={saved.access_hours} hours={saved.hours} color={saved.color} onSave={async (access_hours) => (await save({ access_hours }))?.text ?? null} />;
  const close = () => setOpen(null);
  return (
    <PhonePage title={name} back={back} sub={sub}>
      <HoursSection href={`${href}&v=hours`} schedule={saved.access_hours} hours={saved.hours} color={saved.color} />
      <Section title={t("groups.rules")}>
        <ul className="list">
          <RuleRow name={t("groups.autoTitle")} value={text.removal(saved.auto_remove_hours)} onClick={() => setOpen("auto")} />
          <RuleRow name={t("groups.idleTitle")} value={text.removal(saved.inactive_remove_hours)} sub={t("groups.ownExpiry")} onClick={() => setOpen("idle")} />
        </ul>
      </Section>
      <Section title={t("groups.addresses")}>
        <ul className="list">
          <NavRow href="/guests" title={t("groups.devices")} meta={<span className="num">{t("groups.onlineOf", { on: guests.online, total: guests.list.length })}</span>} />
          <RuleRow name={t("groups.pool")} value={pool ? <span className="num">{pool.start}–{pool.end}</span> : t("groups.noPool")} onClick={() => setOpen("range")} />
          {pool && <NavRow href="/ip-plan?g=guests" title={t("groups.seePlan")} />}
        </ul>
      </Section>
      <Section title={t("groups.appearance")}>
        <ul className="list"><RuleRow name={t("groups.look")} value={t(`groups.icon.${iconKey(guests.look)}`)} lead={<GroupBadge look={guests.look} />} onClick={() => setOpen("look")} /></ul>
      </Section>
      {open === "auto" && <HoursSheet title={t("groups.autoTitle")} label={t("groups.removeSwitch")} value={saved.auto_remove_hours} fallback={24} max={MAX_GUEST_HOURS} onSave={(h) => save({ auto_remove_hours: h })} onClose={close} />}
      {open === "idle" && <HoursSheet title={t("groups.idleTitle")} label={t("groups.removeSwitch")} value={saved.inactive_remove_hours} fallback={6} max={MAX_GUEST_HOURS} onSave={(h) => save({ inactive_remove_hours: h })} onClose={close} />}
      {open === "range" && <RangeSheet optional title={t("groups.pool")} start={settings.network.guest_start} end={settings.network.guest_end} note={t("groups.poolText")} onSave={savePool} onClose={close} />}
      {open === "look" && <LookSheet color={saved.color} icon={saved.icon} onSave={(color, icon) => save({ color, icon })} onClose={close} />}
    </PhonePage>
  );
}
