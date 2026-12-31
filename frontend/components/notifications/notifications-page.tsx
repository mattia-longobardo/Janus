"use client";

import { useState } from "react";

import { Icon } from "@/components/icons";
import { LinkBtn, Status, Switch } from "@/components/kit/basics";
import { Sheet } from "@/components/kit/dialogs";
import { Card, DesktopPage, PhonePage, Section } from "@/components/kit/page";
import { EmptyState, Loaded } from "@/components/kit/states";
import { ChannelBlock, ChannelState, PrioritySelect, QuietBlock, ruleHint } from "@/components/notifications/parts";
import { RulesTable } from "@/components/notifications/rules-table";
import { priorityName, useNotifications, type Notifications } from "@/components/notifications/use-notifications";
import { settingsHref } from "@/components/settings/sections";
import { eventState, eventTypeLabel } from "@/lib/events";
import { useT } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";
import type { Rule } from "@/lib/types";

export function NotificationsPage() {
  const t = useT();
  const notify = useNotifications();
  const phone = usePhone();
  const empty = notify.loaded && notify.ready.length === 0 && (
    <EmptyState icon="bell" title={t("notifications.emptyTitle")} text={t("notifications.emptyText")}>
      <LinkBtn kind="primary" href={settingsHref("channels")}>{t("notifications.emptyAction")}</LinkBtn>
    </EmptyState>
  );
  const body = empty || (
    <Loaded data={notify.data} error={notify.error} onRetry={notify.reload} rows={8}>{() => (phone ? <PhoneBody notify={notify} /> : <DesktopBody notify={notify} />)}</Loaded>
  );
  return phone
    ? <PhonePage title={t("shell.notifications")} sub={t("notifications.leadPhone")} back={{ href: "/more", label: t("shell.more") }}>{body}</PhonePage>
    : <DesktopPage title={t("shell.notifications")} description={t("notifications.lead")}>{body}</DesktopPage>;
}

function Master({ notify }: { notify: Notifications }) {
  const t = useT();
  return <div className="blk"><Switch label={t("notifications.on")} hint={t("notifications.onHint")} checked={notify.data!.settings.enabled} onChange={(enabled) => notify.change({ enabled })} /></div>;
}

function DesktopBody({ notify }: { notify: Notifications }) {
  const t = useT();
  return (
    <>
      <section className="card master" aria-label={t("notifications.master")}><Master notify={notify} /></section>
      <div className="layout2">
        <section aria-labelledby="rules-h">
          <h2 className="card__t rules-h" id="rules-h">{t("notifications.rules")}</h2>
          <RulesTable rules={notify.data!.rules} channels={notify.ready} onChange={notify.changeRule} />
        </section>
        <div className="side">
          {notify.ready.map((c) => <Card key={c} title={t(`notifications.${c}`)} action={<ChannelState notify={notify} channel={c} />}><ChannelBlock notify={notify} channel={c} /></Card>)}
          <Card title={t("notifications.quiet")}><QuietBlock notify={notify} /></Card>
        </div>
      </div>
    </>
  );
}

function PhoneBody({ notify }: { notify: Notifications }) {
  const t = useT();
  const [open, setOpen] = useState<string>();
  const rules = notify.data!.rules;
  const rule = rules.find((r) => r.event_type === open);
  const where = (r: Rule) => {
    const on = notify.ready.filter((c) => r[c]);
    if (!on.length) return t("notifications.noChannel");
    const names = on.map((c) => t(`notifications.${c}`)).join(", ");
    return on.includes("gotify") ? `${names} · ${t("notifications.prioRow", { name: t(priorityName(r.priority)) })}` : names;
  };
  return (
    <>
      <section className="sec set-m"><div className="list"><Master notify={notify} /></div></section>
      {notify.ready.map((c) => <Section key={c} title={t(`notifications.${c}`)} action={<ChannelState notify={notify} channel={c} />}><div className="list"><ChannelBlock notify={notify} channel={c} /></div></Section>)}
      <Section title={t("notifications.rulesShort")}>
        <ul className="list">
          {rules.map((r) => (
            <li key={r.event_type}>
              <button type="button" className="row" aria-haspopup="dialog" onClick={() => setOpen(r.event_type)}>
                <span className="row__b"><span className="row__t row__t--wrap"><Status state={eventState(r.event_type)}>{eventTypeLabel(r.event_type, t)}</Status></span><span className="row__m">{where(r)}</span></span>
                <Icon name="chevron" className="chev" />
              </button>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={t("notifications.quiet")}><div className="list"><QuietBlock notify={notify} /></div></Section>
      {rule && (
        <Sheet title={eventTypeLabel(rule.event_type, t)} onClose={() => setOpen(undefined)}>
          <div className="sheet__b rule">
            {ruleHint(rule.event_type, t) && <p>{ruleHint(rule.event_type, t)}</p>}
            {notify.ready.map((c) => <Switch key={c} label={t(`notifications.${c}`)} checked={rule[c]} onChange={(on) => notify.changeRule({ ...rule, [c]: on })} />)}
            {notify.ready.includes("gotify") && <div className="fld"><label htmlFor="rule-priority">{t("notifications.priority")}</label><PrioritySelect rule={rule} labelled onChange={notify.changeRule} /></div>}
          </div>
        </Sheet>
      )}
    </>
  );
}
