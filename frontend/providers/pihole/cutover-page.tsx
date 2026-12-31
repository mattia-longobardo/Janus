"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { Btn, LinkBtn, Status } from "@/components/kit/basics";
import { Card, DesktopPage, KvRow, PhonePage, Section } from "@/components/kit/page";
import { Banner } from "@/components/kit/states";
import { settingsHref } from "@/components/settings/sections";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";
import { useSettings } from "@/lib/settings-context";

import { usePreflight } from "./use-preflight";

/** Name and value of what Janus does with Pi-hole today; a value Janus does not know is left out. */
function useUsage(): { label: string; value: ReactNode }[] {
  const t = useT();
  const { settings } = useSettings();
  const lease = useFeatures().features?.hours?.lease_s;
  const { quarantine_start, quarantine_end, guest_start, guest_end } = settings.network;
  const range = (from: string, to: string) => <span className="num">{from}–{to.split(".").pop()}</span>;
  const apply = settings.sync_mode === "apply";
  const leaseText = lease ? (lease % 3600 ? t("hours.leaseMin", { n: Math.round(lease / 60) }) : t("hours.leaseH", { n: lease / 3600 })) : null;
  return [
    { label: t("network.use.writes"), value: <Status state={apply ? "ok" : "wait"}>{t(apply ? "network.use.on" : "network.use.dry")}</Status> },
    { label: t("network.use.lease"), value: leaseText },
    { label: t("common.quarantine"), value: range(quarantine_start, quarantine_end) },
    { label: t("network.use.guestPool"), value: guest_start && guest_end ? range(guest_start, guest_end) : null },
  ].filter((row) => row.value !== null);
}

/** Pi-hole · DHCP: are we ready to move DHCP to Pi-hole? The move itself runs from the runbook. */
export function CutoverPage() {
  const t = useT();
  const phone = usePhone();
  const usage = useUsage();
  const { rows, ready, toFix, error, busy, run } = usePreflight();
  const runLabel = busy ? t("network.checks.running") : t(rows ? "network.checks.again" : "network.checks.run");
  const verdict = rows && !error && <Status state={ready ? "ok" : "down"}>{ready ? t("network.checks.ready") : t(phone ? "network.checks.toFix" : "network.checks.notReady", { n: toFix })}</Status>;
  const banner = error && <Banner title={t("network.checks.failed")} action={<Btn onClick={() => void run()}>{t("common.retry")}</Btn>}>{error}</Banner>;

  if (phone) {
    return (
      <PhonePage title={t("shell.piholeDhcp")} back={{ href: "/more", label: t("shell.more") }} sub={t("network.checks.aboutShort")}>
        {banner}
        <Section title={t("network.checks.title")} action={<span role="status">{verdict}</span>} foot={t("network.checks.readOnly")}>
          {rows ? (
            <ul className="list">
              {[...rows].sort((a, b) => Number(b.state === "down") - Number(a.state === "down")).map((r) => (
                <li key={r.id} className="row row--kv"><span className="row__b"><span className="row__t">{r.name}</span><span className="row__sub">{r.detail}</span></span><Status state={r.state}>{r.result}</Status></li>
              ))}
            </ul>
          ) : <p className="sec__f">{t("network.checks.idle")}</p>}
          <p className="b-row"><Btn kind="primary" busy={busy} onClick={() => void run()}>{runLabel}</Btn></p>
        </Section>
        <Section title={t("network.use.title")}>
          <ul className="list">{usage.map((u) => <KvRow key={u.label} label={u.label}>{u.value}</KvRow>)}</ul>
        </Section>
      </PhonePage>
    );
  }
  return (
    <DesktopPage title={t("shell.piholeDhcp")} description={t("network.checks.about")} actions={<LinkBtn href={settingsHref("providers")}>{t("network.providerSettings")}</LinkBtn>}>
      {banner && <div className="banners">{banner}</div>}
      <div className="layout2">
        <Card title={t("network.checks.title")} action={<Btn kind="primary" icon="reset" busy={busy} onClick={() => void run()}>{runLabel}</Btn>}>
          <p className="card__b chk-v" role="status">{verdict || (!rows && t("network.checks.idle"))}</p>
          {rows && (
            <div className="chk-t">
              <table className="dt">
                <caption className="vh">{t("network.checks.title")}</caption>
                <thead><tr><th scope="col">{t("network.checks.check")}</th><th scope="col">{t("network.checks.result")}</th><th scope="col">{t("network.checks.detail")}</th></tr></thead>
                <tbody>{rows.map((r) => <tr key={r.id}><th scope="row">{r.name}</th><td><Status state={r.state}>{r.result}</Status></td><td>{r.detail}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </Card>
        <aside className="side" aria-label={t("network.use.title")}>
          <Card title={t("network.use.title")} foot={<><Link href="/ip-plan">{t("shell.ipplan")}</Link><Link href={settingsHref("enforcement")}>{t("network.use.enforcement")}</Link></>}>
            <dl className="kv">{usage.map((u) => <div key={u.label} className="kv__r"><dt>{u.label}</dt><dd>{u.value}</dd></div>)}</dl>
          </Card>
        </aside>
      </div>
    </DesktopPage>
  );
}
