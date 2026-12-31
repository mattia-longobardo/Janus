"use client";

import { useState } from "react";

import { Btn, Status } from "@/components/kit/basics";
import { Modal, useDialogs } from "@/components/kit/dialogs";
import { Block, FormBtn } from "@/components/settings/parts";
import { SyncNow, type SyncDiff } from "@/components/sync-now";
import { api, errorText } from "@/lib/api";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";

type Mode = "dry-run" | "apply";

export function EnforcementSection() {
  const t = useT();
  const { settings, reload } = useSettings();
  const { features } = useFeatures();
  const { confirm, toast } = useDialogs();
  const [plan, setPlan] = useState<SyncDiff | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const dhcp = features?.providers?.dhcp;
  const applying = settings.sync_mode === "apply";
  const canWrite = hasCapability(features, "dhcp", "reservations");
  const quarantine = hasCapability(features, "dhcp", "quarantine");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (err) {
      setPlan(null);
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  }
  const switchTo = (mode: Mode) => run(async () => {
    await api.post("/sync/mode", { mode });
    setPlan(null);
    await reload();
    toast(t(mode === "apply" ? "settings.nowApply" : "settings.nowDry"));
  });
  const review = () => run(async () => setPlan(await api.get<SyncDiff>("/sync/plan")));
  async function toDry() {
    if (await confirm({ title: t("settings.dryTitle"), text: t("settings.dryText"), action: t("settings.dryConfirm") })) await switchTo("dry-run");
  }

  return (
    <>
      <Block title={t("settings.writes")} state={<Status state={!dhcp ? "off" : applying ? "ok" : "wait"}>{t(!dhcp ? "settings.writesNone" : applying ? "settings.writesOn" : "settings.writesOff")}</Status>}>
        <p>{!dhcp ? t("settings.writesNoneText") : applying ? t("settings.writesOnText", { provider: dhcp.label }) : t("settings.writesOffText")}</p>
        {error && <p className="note note--down" role="alert">{error}</p>}
        <div className="acts2">
          {applying
            ? <FormBtn busy={busy} onClick={() => void toDry()}>{t("settings.toDry")}</FormBtn>
            : <FormBtn tone="p" busy={busy} disabled={!canWrite} onClick={() => void review()}>{t("settings.toApply")}</FormBtn>}
        </div>
        <SyncNow />
      </Block>
      {dhcp && (
        <Block title={t("settings.newDevices")} state={<Status state={quarantine && applying ? "ok" : "off"}>{t(!quarantine ? "settings.notSupported" : applying ? "settings.active" : "settings.notApplied")}</Status>}>
          <p>{quarantine ? t("settings.newDevicesText") : t("settings.noQuarantine", { provider: dhcp.label })}</p>
        </Block>
      )}
      <Block title={t("settings.arp")} state={<span className="tg3">{t("settings.planned")}</span>}><p>{t("settings.arpText")}</p></Block>
      {plan && (
        <Modal
          title={t("settings.applyTitle")}
          onClose={() => setPlan(null)}
          footer={<>
            <Btn onClick={() => setPlan(null)}>{t("common.cancel")}</Btn>
            <Btn kind="primary" busy={busy} onClick={() => void switchTo("apply")}>{t("settings.applyConfirm")}</Btn>
          </>}
        >
          <p>{t("settings.applyText", { provider: dhcp?.label ?? "DHCP" })}</p>
          <div className="cfm__b">
            <dl className="counts">
              {([["settings.toAdd", plan.to_add], ["settings.toRemove", plan.to_remove], ["settings.failed", plan.failed]] as const).map(([key, items]) => (
                <div key={key}><dt>{t(key)}</dt><dd className="num">{items.length}</dd></div>
              ))}
            </dl>
          </div>
        </Modal>
      )}
    </>
  );
}
