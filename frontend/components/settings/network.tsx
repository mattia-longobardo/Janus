"use client";

import { useState } from "react";

import { TextField } from "@/components/kit/basics";
import { errorField, networkPatch, toDraft, type NetPatch } from "@/components/settings-network";
import { PartError, useFormPart } from "@/components/settings/form";
import { Block } from "@/components/settings/parts";
import { ApiError, api, errorText } from "@/lib/api";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import type { NetworkField } from "@/lib/types";

export function NetworkSection() {
  const t = useT();
  const { settings, reload } = useSettings();
  const { features } = useFeatures();
  const [draft, setDraft] = useState<Partial<Record<NetworkField, string>>>({});
  const [bad, setBad] = useState<{ field: NetworkField; text: string }>();
  const value = { ...toDraft(settings), ...draft };
  const patch: NetPatch = networkPatch(value, settings);
  const error = useFormPart("network", {
    changes: Object.keys(patch).length,
    save: async () => {
      setBad(undefined);
      try {
        await api.put("/settings", { network: patch });
      } catch (err) {
        const field = err instanceof ApiError && err.status === 422 ? errorField(err.message) : null;
        // The field says which one it is: drop "subnet: " from the sentence.
        if (field) setBad({ field, text: errorText(err, t).replace(/^[\p{L}_ ]+: /u, "") });
        throw err;
      }
      await reload();
      setDraft({});
    },
    reset: () => { setDraft({}); setBad(undefined); },
  });

  const field = (name: NetworkField) => ({
    value: value[name],
    error: bad?.field === name ? bad.text : undefined,
    onChange: (e: { target: { value: string } }) => {
      setDraft({ ...draft, [name]: e.target.value });
      if (bad?.field === name) setBad(undefined);
    },
    required: true,
    spellCheck: false,
    className: "num",
  });
  const dhcp = features?.providers?.dhcp;

  return (
    <>
      <Block>
        {!bad && <PartError id="network" error={error} />}
        <div className="fgrid">
          <TextField label={t("settings.subnet")} hint={t("settings.subnetHint")} {...field("subnet")} />
          <TextField label={t("settings.gateway")} {...field("gateway")} />
          <TextField label={t("settings.iface")} autoCapitalize="off" {...field("sentinel_interface")} />
          <TextField label={t("settings.sweep")} hint={t("settings.sweepHint")} type="number" min={10} max={3600} unit={t("common.secondsUnit")} {...field("sweep_interval_s")} />
        </div>
        <p className="note">{t("settings.networkNote")}</p>
      </Block>
      <Block title={t("common.quarantine")}>
        {hasCapability(features, "dhcp", "quarantine") ? (
          <>
            <p>{t("settings.quarantineText")}</p>
            <div className="two">
              <TextField label={t("settings.quarantineFrom")} {...field("quarantine_start")} />
              <TextField label={t("settings.quarantineTo")} {...field("quarantine_end")} />
            </div>
          </>
        ) : <p>{dhcp ? t("settings.noQuarantine", { provider: dhcp.label }) : t("settings.noQuarantineNone")}</p>}
      </Block>
      <Block title={t("settings.portScan")}>
        <p>{t("settings.portScanText")}</p>
        <div className="two">
          <TextField label={t("settings.scanFrom")} type="time" {...field("scan_window_start")} />
          <TextField label={t("settings.scanTo")} type="time" {...field("scan_window_end")} />
        </div>
      </Block>
    </>
  );
}
