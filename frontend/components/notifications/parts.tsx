"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Status, Switch, TextField } from "@/components/kit/basics";
import { failingNow, priorityName, type Channel, type Notifications } from "@/components/notifications/use-notifications";
import { FormBtn } from "@/components/settings/parts";
import { settingsHref } from "@/components/settings/sections";
import { useCanEdit } from "@/lib/can-edit";
import { eventTypeLabel } from "@/lib/events";
import { useT, type Key } from "@/lib/i18n";
import { isKey } from "@/lib/i18n/messages";
import { useSettings } from "@/lib/settings-context";
import type { NotifySettings, Rule } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

const PRIORITIES = Array.from({ length: 11 }, (_, n) => n);
const NIGHT = { quiet_start: "23:00", quiet_end: "07:00" };

export function ChannelState({ notify, channel }: { notify: Notifications; channel: Channel }) {
  const t = useT();
  const enabled = notify.data?.settings[`${channel}_enabled`];
  if (!enabled) return <Status state="off">{t("notifications.off")}</Status>;
  const failing = failingNow(notify.data?.delivery?.[channel]);
  return <Status state={failing ? "down" : "ok"}>{t(failing ? "notifications.failing" : "notifications.ready")}</Status>;
}

/** One channel: on or off, where it sends, a test and how the last deliveries went. */
export function ChannelBlock({ notify, channel }: { notify: Notifications; channel: Channel }) {
  const t = useT();
  const format = useFormat();
  const { settings: app } = useSettings();
  const settings = notify.data!.settings;
  const delivery = notify.data!.delivery?.[channel];
  const name = t(`notifications.${channel}`);
  const test = notify.tests[channel];
  const sent = delivery?.last_success_at ? t("notifications.lastSent", { when: format.when(delivery.last_success_at) }) : t("notifications.neverSent");
  return (
    <div className="blk">
      <Switch label={t("notifications.sendOn", { channel: name })} checked={settings[`${channel}_enabled`]} onChange={(on) => notify.change({ [`${channel}_enabled`]: on })} />
      {channel === "email"
        ? <LiveField label={t("notifications.recipient")} type="email" value={settings.email_recipient} hint={app.channels.email_sender ? t("notifications.sender", { name: app.channels.email_sender }) : undefined} onCommit={(email_recipient) => notify.change({ email_recipient })} />
        : app.channels.gotify_url && <p className="wrap">{t("notifications.server", { name: app.channels.gotify_url })}</p>}
      <div className="acts2">
        <FormBtn busy={test?.busy} onClick={() => void notify.test(channel)}>{t("notifications.test")}</FormBtn>
        <small aria-live="polite" className={test?.bad ? "err" : undefined} suppressHydrationWarning>{test?.text ?? sent}</small>
        <span className="sp" />
        <Link className="xb xb--link" href={settingsHref("channels")} aria-label={`${t("notifications.configure")}: ${name}`}>{t("notifications.configure")}</Link>
      </div>
      {delivery?.last_failure_at && (
        <small className={clsx("wrap", failingNow(delivery) && "err")}>{t("notifications.lastError", { when: format.when(delivery.last_failure_at), error: delivery.last_error || t("notifications.noDetail") })}</small>
      )}
    </div>
  );
}

/** A field that saves when it loses the focus or on Enter. */
function LiveField({ value, onCommit, ...props }: { label: string; value: string; onCommit: (value: string) => void; type: string; hint?: string; className?: string; required?: boolean }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <TextField
      {...props}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={(e) => (e.target.checkValidity() ? draft !== value && onCommit(draft) : e.target.reportValidity())}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

export function QuietBlock({ notify }: { notify: Notifications }) {
  const t = useT();
  const { quiet_start, quiet_end } = notify.data!.settings;
  const on = Boolean(quiet_start && quiet_end);
  const time = (key: keyof NotifySettings & `quiet_${string}`, label: Key, value: string) =>
    <LiveField label={t(label)} type="time" className="num" required value={value} onCommit={(next) => notify.change({ [key]: next })} />;
  return (
    <div className="blk">
      <Switch label={t("notifications.quietOn")} hint={t("notifications.quietHint")} checked={on} onChange={(next) => notify.change(next ? NIGHT : { quiet_start: null, quiet_end: null })} />
      {on && <div className="two">{time("quiet_start", "notifications.quietFrom", quiet_start!)}{time("quiet_end", "notifications.quietTo", quiet_end!)}</div>}
      <p className="note">{t("notifications.quietNote", { event: eventTypeLabel("device.new", t) })}</p>
    </div>
  );
}

export function PrioritySelect({ rule, onChange, labelled = false }: { rule: Rule; onChange: (rule: Rule) => void; labelled?: boolean }) {
  const t = useT();
  const canEdit = useCanEdit();
  return (
    <select
      className="input"
      aria-label={labelled ? undefined : t("notifications.priorityOf", { name: eventTypeLabel(rule.event_type, t) })}
      id={labelled ? "rule-priority" : undefined}
      value={rule.priority}
      disabled={!rule.gotify || !canEdit}
      onChange={(e) => onChange({ ...rule, priority: Number(e.target.value) })}
    >
      {PRIORITIES.map((level) => (
        <option key={level} value={level}>{t(level === rule.default_priority ? "notifications.prioDefault" : "notifications.prioOption", { level, name: t(priorityName(level)) })}</option>
      ))}
    </select>
  );
}

/** One line about when an event is sent, for those that need it. */
export function ruleHint(type: string, t: ReturnType<typeof useT>): string | null {
  const key = `notifications.hint.${type}`;
  return isKey(key) ? t(key) : null;
}
