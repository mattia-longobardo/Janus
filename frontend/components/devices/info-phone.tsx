"use client";

import { useId, useState } from "react";

import { HoursBlock, PresenceStrip, PresenceWeek, shareText, TodoText, usePresence, useScanText, useTodo } from "@/components/devices/info-parts";
import { MuteButton, useConnection } from "@/components/devices/info-desktop";
import { useAccessChoices, useAccessRows } from "@/components/devices/use-access";
import { useIdentity, type DeviceState, type Security } from "@/components/devices/use-device";
import { useDnsLog } from "@/components/devices/use-dns";
import { useGroupPick } from "@/components/devices/use-group-pick";
import { HoursTag } from "@/components/hours";
import { Btn, LinkBtn, Switch } from "@/components/kit/basics";
import { useDialogs } from "@/components/kit/dialogs";
import { KvRow, NavRow, Section } from "@/components/kit/page";
import { useCanEdit } from "@/lib/can-edit";
import { useT } from "@/lib/i18n";
import { riskReason } from "@/lib/issues";
import type { Access, Device, DnsActivity, Group } from "@/lib/types";
import { useFormat } from "@/lib/use-format";
import { useResource } from "@/lib/use-resource";

export function PhoneInfo({ device, state, security, tabHref }: { device: Device; state: DeviceState; security: Security; tabHref: (tab: "dns" | "events") => string }) {
  const t = useT();
  const todo = useTodo(device, security);
  const { group } = state;
  const scan = useScanText(device, group, security.scanWindow);
  return (
    <>
      {todo.bad && <section className="alert"><h2>{t("devices.todo")}</h2><TodoText todo={todo} /></section>}
      <AccessSection device={device} groups={state.groups} group={group} />
      {group?.access_hours && (
        <Section title={t("hours.title")} action={<HoursTag hours={device.hours} />}>
          <div className="list"><HoursBlock device={device} group={group} title={false} /><ul className="list list--in"><NavRow href={`/groups?edit=${group.id}`} title={t("devices.hoursInGroup")} meta={t("devices.hoursInGroupHint", { group: group.name })} /></ul></div>
        </Section>
      )}
      <NetworkSection device={device} />
      <Section title={t("devices.openPorts")} foot={<span suppressHydrationWarning>{scan}</span>}>
        {security.services.length === 0
          ? <p className="list pad">{!security.data ? security.error ?? t("common.loading") : t(device.last_scan_at ? "devices.noPorts" : "devices.notScanned")}</p>
          : (
            <ul className="list">
              {security.services.map((s) => (
                <li key={`${s.port}/${s.proto}`} className="row row--kv port">
                  <span className="row__b"><span className="row__t num">{s.port}/{s.proto}</span><span className="row__sub">{s.service ?? t("common.unknown")}{s.version && ` · ${s.version}`}{s.risk_reason && ` · ${riskReason(s.risk_reason, t)}`}</span></span>
                  <span className={s.risk === "none" || s.muted ? "risk is-low" : "risk"}>{t(s.muted ? "devices.risk.muted" : `devices.risk.${s.risk}`)}</span>
                  <MuteButton service={s} security={security} />
                </li>
              ))}
            </ul>
          )}
      </Section>
      {!todo.bad && (todo.reasons.length > 0 || todo.tips.length > 0) && <Section title={t("devices.todo")}><div className="list pad"><TodoText todo={todo} /></div></Section>}
      <PresenceSection device={device} />
      <ActivitySection device={device} tabHref={tabHref} />
      <IdentitySection device={device} />
    </>
  );
}

function AccessSection({ device, groups, group }: { device: Device; groups: readonly Group[]; group: Group | undefined }) {
  const t = useT();
  const id = useId();
  const canEdit = useCanEdit();
  const { pick, toast } = useDialogs();
  const pickGroup = useGroupPick();
  const rows = useAccessRows(device);
  const choices = useAccessChoices(device);
  if (device.access === "guest") return <Section title={t("common.access")} foot={t("devices.accessGuest")}><div className="pad-x"><LinkBtn className="wide" href="/guests">{t("devices.openGuests")}</LinkBtn></div></Section>;
  if (device.access === "pending") return <Section title={t("common.access")} foot={t("devices.accessPending")}><ul className="list"><KvRow label={t("common.access")}>{t("common.access.pending")}</KvRow></ul></Section>;
  if (device.access === "blocked" && device.group_id === null) return <Section title={t("common.access")} foot={t("devices.accessNoGroup")}><ul className="list"><KvRow label={t("common.access")}>{t("common.access.blocked")}</KvRow></ul></Section>;

  const report = (failed: string | null) => { if (failed) toast(t("common.changeFailed", { reason: failed })); };
  async function chooseGroup() {
    const next = await pickGroup(t("common.group"), groups, device.group_id);
    if (next) await rows.setGroup(next);
  }
  async function chooseAccess() {
    const options = choices.map((a) => ({ value: a, label: t(`common.access.${a}`), small: t(`common.accessHint.${a as "authorized" | "lan_only" | "blocked"}`) }));
    const next = (await pick(t("common.access"), options, device.access)) as Access | null;
    if (next && next !== device.access) report(await rows.setAccess(next));
  }
  const row = (label: string, value: string, onClick: () => void) => canEdit
    ? <NavRow onClick={onClick} title={<span className="k">{label}</span>} value={value} />
    : <KvRow label={label}>{value}</KvRow>;
  return (
    <Section title={t("common.access")} foot={t(device.static_ip ? "devices.reservedHint" : "devices.dynamicHint")}>
      <ul className="list">
        {row(t("common.group"), group?.name ?? t("devices.noGroup"), () => void chooseGroup())}
        {row(t("common.access"), t(`common.access.${device.access}`), () => void chooseAccess())}
        <li className="row row--kv">
          <span className="row__k" id={id}>{t("devices.reservedIp")}</span>
          {device.static_ip && <span className="row__v num">{device.static_ip}</span>}
          <Switch labelledBy={id} checked={device.static_ip !== null} disabled={!group && !device.static_ip} onChange={(on) => void (on ? rows.reserveFirst() : rows.setIp(null)).then(report)} />
        </li>
      </ul>
    </Section>
  );
}

function NetworkSection({ device }: { device: Device }) {
  const t = useT();
  const format = useFormat();
  const { toast } = useDialogs();
  const connection = useConnection(device);
  const wrong = device.issues.some((i) => i.kind === "ip_mismatch");
  const copy = (label: string, value: string | null) => (
    <li className="row row--kv">
      <span className="row__k">{label}</span>
      {value ? <button type="button" className="ib num" aria-label={t("devices.copyNamed", { label, value })} onClick={() => void navigator.clipboard?.writeText(value).then(() => toast(t("devices.copied", { value })), () => {})}>{value}</button> : <span className="row__v">—</span>}
    </li>
  );
  return (
    <Section title={t("devices.network")} action={<span className="hint">{t("devices.tapToCopy")}</span>} foot={wrong ? <span className="err">{t("devices.wrongIp")}</span> : undefined}>
      <ul className="list">
        {copy(t("devices.ip"), device.last_ip)}
        {copy("MAC", device.mac)}
        {connection && <KvRow label={t("devices.connection")}>{connection}</KvRow>}
        {device.dhcp_hostname && <KvRow label={t("devices.dhcpName")}><span className="num">{device.dhcp_hostname}</span></KvRow>}
        <KvRow label={t("devices.firstSeen")}><span className="num">{format.dateTime(device.first_seen)}</span></KvRow>
        <KvRow label={t("devices.lastSeen")}><span className="num" suppressHydrationWarning>{device.online ? t("devices.now") : format.dateTime(device.last_seen)}</span></KvRow>
      </ul>
    </Section>
  );
}

function PresenceSection({ device }: { device: Device }) {
  const t = useT();
  const { data, days, error } = usePresence(device);
  const [week, setWeek] = useState(false);
  return (
    <Section
      title={t("devices.presence")}
      action={<div className="chips chips--in" role="group" aria-label={t("devices.dns.period")}>{[false, true].map((v) => <button key={String(v)} type="button" className="chip" aria-pressed={week === v} onClick={() => setWeek(v)}>{t(v ? "devices.days7" : "devices.hours24")}</button>)}</div>}
      foot={data && week ? shareText(days, t) : undefined}
    >
      <div className="list pad">
        {!data ? error ?? t("common.loading") : week
          ? <><PresenceWeek days={days} /><div className="strip__x strip__x--w" aria-hidden="true"><span>00</span><span>12</span><span>24</span></div></>
          : <><PresenceStrip presence={data} /><div className="strip__x" aria-hidden="true"><span>{t("devices.ago24")}</span><span>{t("devices.now")}</span></div></>}
      </div>
    </Section>
  );
}

function ActivitySection({ device, tabHref }: { device: Device; tabHref: (tab: "dns" | "events") => string }) {
  const t = useT();
  const log = useDnsLog();
  const day = useResource<DnsActivity>(log.available && device.last_ip ? `/devices/${device.id}/dns?hours=24` : null).data;
  return (
    <Section title={t("devices.activity")}>
      <ul className="list">
        <NavRow href={tabHref("dns")} title={t("devices.dns.title")} meta={day ? t("devices.queriesToday", { n: day.total }) : log.loaded && !log.available ? t("devices.dns.noProvider") : undefined} />
        <NavRow href={tabHref("events")} title={t("devices.tab.events")} meta={t("devices.eventsHint")} />
      </ul>
    </Section>
  );
}

const MAIN = ["type", "vendor", "model", "hostname"];

function IdentitySection({ device }: { device: Device }) {
  const t = useT();
  const { facts, loaded, error } = useIdentity(device);
  if (!facts.length) return <Section title={t("devices.identity")}><p className="list pad">{loaded ? t("devices.identityNone") : error ?? t("common.loading")}</p></Section>;
  const row = (f: (typeof facts)[number]) => <li key={f.field} className="row row--kv"><span className="row__k">{t(`devices.fact.${f.field}`)}</span><span className="row__v wrap">{f.fact.value}<span className="src">{f.source}</span></span></li>;
  const more = facts.filter((f) => !MAIN.includes(f.field));
  return (
    <>
      <Section title={t("devices.identity")}><ul className="list">{facts.filter((f) => MAIN.includes(f.field)).map(row)}</ul></Section>
      {more.length > 0 && <Section title={t("devices.moreClues")}><ul className="list">{more.map(row)}</ul></Section>}
    </>
  );
}

/** The one command under the thumb: approve what waits, unblock what is blocked, else block. */
export function PrimaryAction({ device, state, onApprove }: { device: Device; state: DeviceState; onApprove: () => void }) {
  const t = useT();
  if (device.access === "pending") return <LinkBtn kind="primary" href={`/pending#${device.id}`}>{t("devices.approve")}</LinkBtn>;
  if (device.access !== "blocked") return <Btn kind="danger" write onClick={() => void state.actions.block([device])}>{t("common.block")}</Btn>;
  if (device.group_id === null) return <Btn kind="primary" write onClick={onApprove}>{t("devices.approve")}</Btn>;
  return <Btn kind="primary" write onClick={() => void state.actions.unblock(device)}>{t("common.unblock")}</Btn>;
}
