"use client";

import Link from "next/link";
import { useState } from "react";

import { SelectField, Status, TextField } from "@/components/kit/basics";
import { Loaded } from "@/components/kit/states";
import { PartError, useFormPart } from "@/components/settings/form";
import { Block, sameUrl, SecretField } from "@/components/settings/parts";
import { api } from "@/lib/api";
import { useFeatures } from "@/lib/features";
import { useI18n } from "@/lib/i18n";
import type { ChannelsView, EmailValues } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

type Draft = {
  gotify: { url?: string; token?: string };
  email: { host?: string; port?: string; security?: EmailValues["security"]; user?: string; password?: string; sender?: string };
};
const PROTOCOLS = [["ssl", "SSL/TLS"], ["starttls", "STARTTLS"]] as const; // names, the same in every language
const EMPTY: Draft = { gotify: {}, email: {} };

// Drop keys the user left untouched (or set back to the stored value), so only real edits are sent.
function changed(draft: Record<string, string | number | undefined>, current: object): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(draft)) {
    if (value !== undefined && (current as Record<string, unknown>)[key] !== value) out[key] = value;
  }
  return out;
}

export function ChannelsSection() {
  const { data, error, reload, setData } = useResource<ChannelsView>("/notifications/channels");
  return <Loaded data={data} error={error} onRetry={reload} rows={3}>{(view) => <ChannelsForm view={view} onSaved={setData} />}</Loaded>;
}

function ChannelsForm({ view, onSaved }: { view: ChannelsView; onSaved: (view: ChannelsView) => void }) {
  const { t, rich } = useI18n();
  const { features, reload: reloadFeatures } = useFeatures();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [round, setRound] = useState(0);
  const g = view.gotify.values;
  const e = view.email.values;
  const setG = (patch: Draft["gotify"]) => setDraft((d) => ({ ...d, gotify: { ...d.gotify, ...patch } }));
  const setE = (patch: Draft["email"]) => setDraft((d) => ({ ...d, email: { ...d.email, ...patch } }));

  const gotify = changed(draft.gotify, g);
  const { port, ...rest } = draft.email;
  const email = changed({ ...rest, port: port?.trim() ? Number(port) : undefined }, e);
  const clear = () => { setDraft(EMPTY); setRound((n) => n + 1); };
  const error = useFormPart("channels", {
    changes: Object.keys(gotify).length + Object.keys(email).length,
    save: async () => {
      onSaved(await api.put<ChannelsView>("/notifications/channels", {
        ...(Object.keys(gotify).length ? { gotify } : {}),
        ...(Object.keys(email).length ? { email } : {}),
      }));
      clear();
      await reloadFeatures();
    },
    reset: clear,
  });
  const smtpMoved = !sameUrl(draft.email.host ?? e.host, e.host) || "port" in email || "security" in email;
  const status = (ready: boolean) => <Status state={ready ? "ok" : "off"}>{t(ready ? "settings.ready" : "settings.notReady")}</Status>;

  return (
    <>
      <Block title={t("settings.smtp")} state={status(view.email.ready)}>
        <PartError id="channels" error={error} />
        <div className="fgrid">
          <TextField label={t("settings.smtpHost")} className="num" autoCapitalize="off" spellCheck={false} value={draft.email.host ?? e.host} onChange={(ev) => setE({ host: ev.target.value })} />
          <TextField label={t("settings.smtpPort")} className="num" type="number" min={1} max={65535} required value={draft.email.port ?? String(e.port)} onChange={(ev) => setE({ port: ev.target.value })} />
          <SelectField label={t("settings.smtpSecurity")} value={draft.email.security ?? e.security} onChange={(ev) => setE({ security: ev.target.value as EmailValues["security"] })}>
            {PROTOCOLS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            <option value="none">{t("settings.smtpNone")}</option>
          </SelectField>
          <TextField label={t("settings.smtpUser")} autoComplete="off" autoCapitalize="off" spellCheck={false} value={draft.email.user ?? e.user} onChange={(ev) => setE({ user: ev.target.value })} />
          <SecretField key={`e-${round}`} label={t("settings.smtpPassword")} isSet={e.password} value={draft.email.password} onChange={(password) => setE({ password })} again={smtpMoved && t("settings.smtpAgain")} />
          <TextField label={t("settings.smtpSender")} type="email" value={draft.email.sender ?? e.sender} onChange={(ev) => setE({ sender: ev.target.value })} />
        </div>
        <p className="note">{t("settings.smtpNote")}</p>
      </Block>
      <Block title="Gotify" state={status(view.gotify.ready)}>
        <div className="fgrid">
          <TextField label={t("settings.gotifyUrl")} type="url" className="num" spellCheck={false} value={draft.gotify.url ?? g.url} onChange={(ev) => setG({ url: ev.target.value })} />
          <SecretField key={`g-${round}`} label={t("settings.gotifyToken")} isSet={g.token} value={draft.gotify.token} onChange={(token) => setG({ token })} again={!sameUrl(draft.gotify.url ?? g.url, g.url) && t("settings.gotifyAgain")} />
        </div>
      </Block>
      <Block>
        <p>{features?.notify?.email || features?.notify?.gotify
          ? rich("settings.channelsNote", { link: <Link key="l" href="/notifications">{t("shell.notifications")}</Link> })
          : t("settings.channelsLater")}</p>
      </Block>
    </>
  );
}
