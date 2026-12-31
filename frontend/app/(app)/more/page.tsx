"use client";

import { Card, DesktopPage, KvRow, NavRow, PhonePage, Section } from "@/components/kit/page";
import { LangSwitch, ThemePicker } from "@/components/shell/preferences";
import { useNav } from "@/components/shell/rail";
import { Status } from "@/components/kit/basics";
import { logout } from "@/lib/auth-actions";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";
import { SECTIONS, TABS, type NavItem } from "@/lib/nav";
import { providerPill } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import { useShell } from "@/lib/shell-context";
import { useFormat } from "@/lib/use-format";

/** Phone tab "More": everything that is not a daily task, by job. On a wide screen the menu already has it. */
export default function MorePage() {
  const t = useT();
  const format = useFormat();
  const phone = usePhone();
  const nav = useNav().filter((i) => !(TABS as readonly string[]).includes(i.href));
  const { settings } = useSettings();
  const { features } = useFeatures();
  const { user } = useShell();
  const pill = providerPill(features, settings.sync_mode);
  const lists = [
    { id: "main", title: t("shell.network"), items: nav.filter((i) => i.section === "main" || i.section === "addresses") },
    ...SECTIONS.filter((s) => s.id === "integrations" || s.id === "system").map((s) => ({ id: s.id, title: t(s.label!), items: nav.filter((i) => i.section === s.id) })),
  ].filter((l) => l.items.length > 0);
  const value = (item: NavItem & { n: number }) => (item.n > 0 ? <span className="num">{item.n}</span> : undefined);

  if (!phone) {
    return (
      <DesktopPage title={t("shell.more")}>
        <Card title={t("shell.appearance")}><div className="blk"><LangSwitch long /><ThemePicker /></div></Card>
      </DesktopPage>
    );
  }
  return (
    <PhonePage title={t("shell.more")}>
      {lists.map((l) => (
        <Section key={l.id} title={l.title}>
          <ul className="list">{l.items.map((i) => <NavRow key={i.href} href={i.href} icon={i.icon} title={t(i.label)} value={value(i)} />)}</ul>
        </Section>
      ))}
      <Section title={t("shell.appearance")}>
        <div className="prefs lang--l"><LangSwitch long /><ThemePicker className="seg" /></div>
      </Section>
      <Section title="Janus">
        <ul className="list">
          <KvRow label={t("shell.user")}>{user}</KvRow>
          <KvRow label={t("shell.networkProvider")}><Status state={pill.state}>{t(pill.key, { name: pill.name ?? "" })}</Status></KvRow>
          <KvRow label={t("shell.lastScanLabel")}><span className="num" suppressHydrationWarning>{format.ago(settings.status.last_sweep_at)}</span></KvRow>
          <KvRow label={t("shell.timezone")}>{settings.timezone}</KvRow>
          <li><form action={logout}><button className="row row--danger" type="submit">{t("shell.signOut")}</button></form></li>
        </ul>
      </Section>
    </PhonePage>
  );
}
