"use client";

import { useState } from "react";

import { SelectField, Status } from "@/components/kit/basics";
import { Loaded } from "@/components/kit/states";
import { PartError, useFormPart } from "@/components/settings/form";
import { Block, FormBtn, sameUrl } from "@/components/settings/parts";
import { ApiError, api, errorText } from "@/lib/api";
import { translateBackend } from "@/lib/backend-text";
import { useFeatures } from "@/lib/features";
import { useT, type T } from "@/lib/i18n";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import type { ProviderKind, ProviderRole, ProvidersList } from "@/lib/types";
import { useResource } from "@/lib/use-resource";
import { GenericConfigForm } from "@/providers/generic-config-form";
import { PROVIDER_UI } from "@/providers/registry";

const NONE = "none";
const SAME = "same"; // DNS served by the DHCP provider's own connection

export function ProvidersSection() {
  const t = useT();
  const { data, error, reload } = useResource<ProvidersList>("/providers");
  return (
    <Loaded data={data} error={error} onRetry={reload} rows={3}>
      {(list) => (
        <>
          <Role role="dhcp" list={list} reload={reload} />
          <Role role="dns" list={list} reload={reload} />
          <Block><p className="note">{t("settings.role.env")}</p></Block>
        </>
      )}
    </Loaded>
  );
}

/** What the network loses with another DHCP provider, compared with the saved one. */
function losses(list: ProvidersList, next: ProviderKind | undefined, t: T): string {
  const now = list.available.find((k) => k.kind === list.roles.dhcp?.kind);
  if (!now || !next) return "";
  return [
    now.policies.includes("lan_only") && !next.policies.includes("lan_only") && t("settings.role.loseLan"),
    now.capabilities.includes("quarantine") && !next.capabilities.includes("quarantine") && t("settings.role.loseQuarantine"),
  ].filter(Boolean).join(", ");
}

function Role({ role, list, reload }: { role: ProviderRole; list: ProvidersList; reload: () => Promise<void> }) {
  const t = useT();
  const { features, reload: reloadFeatures } = useFeatures();
  const { reload: reloadSettings } = useSettings();
  const view = list.roles[role];
  const dhcp = list.roles.dhcp;
  const title = t(`settings.role.${role}`);
  const canShare = role === "dns" && Boolean(dhcp && list.available.find((k) => k.kind === dhcp.kind)?.roles.includes("dns"));
  const savedChoice = view ? (role === "dns" && view.shared ? SAME : view.kind) : NONE;

  const [choice, setChoice] = useState<string>();
  const [patch, setPatch] = useState<Record<string, unknown>>({});
  const [round, setRound] = useState(0);
  const [refused, setRefused] = useState(false);
  const [test, setTest] = useState<{ busy?: boolean; bad?: boolean; text: string }>();

  const selected = choice ?? savedChoice;
  const kinds = list.available.filter((k) => k.roles.includes(role));
  const spec = kinds.find((k) => k.kind === selected);
  const config = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
  const switched = selected !== savedChoice;
  // The saved values only describe the provider that is saved; a newly picked one starts from its defaults.
  const base: Record<string, unknown> = view && selected === view.kind && savedChoice !== SAME ? view.config : {};
  const moved = "url" in config && !sameUrl(config.url, base.url);

  function clear() {
    setChoice(undefined);
    setPatch({});
    setRound((n) => n + 1);
    setRefused(false);
    setTest(undefined);
  }

  const error = useFormPart(`providers.${role}`, {
    changes: Number(switched) + Object.keys(config).length,
    save: async () => {
      setRefused(false);
      try {
        await api.put(`/providers/${role}`, selected === SAME ? { same_as: "dhcp" } : selected === NONE ? { kind: null } : { kind: selected, config });
      } catch (err) {
        setRefused(err instanceof ApiError && err.status === 409);
        throw err;
      }
      // A new DHCP provider puts Janus back in dry-run, and the menu and pages follow the providers.
      await Promise.all([reload(), reloadFeatures(), reloadSettings()]);
      clear();
    },
    reset: clear,
  });
  const dirty = switched || Object.keys(config).length > 0;

  async function runTest() {
    setTest({ busy: true, text: t("settings.testing") });
    try {
      const { ok, detail } = await api.post<{ ok: boolean; detail: string }>(`/providers/${role}/test`);
      const text = translateBackend(detail, t);
      setTest({ bad: !ok, text: ok ? t("settings.testOk", { detail: text }) : text });
    } catch (err) {
      setTest({ bad: true, text: errorText(err, t) });
    }
  }

  const live = features?.providers?.[role];
  const state = !view ? null : live?.down_since ? <Status state="down">{t("settings.role.down")}</Status> : <Status state="ok">{t("settings.role.connected")}</Status>;
  const lost = role === "dhcp" && switched ? losses(list, spec, t) : "";
  const Form = (spec && PROVIDER_UI[spec.kind]?.SettingsForm) ?? GenericConfigForm;

  return (
    <Block title={title} state={state}>
      <p>{t(`settings.role.${role}Text`)}</p>
      <PartError id={`providers.${role}`} title={refused ? t("settings.role.refused") : undefined} error={error} />
      <SelectField
        label={t("settings.role.provider", { role: title })}
        hint={spec?.description ? translateBackend(spec.description, t) : undefined}
        value={selected}
        onChange={(e) => { setChoice(e.target.value); setPatch({}); setTest(undefined); }}
      >
        {canShare && <option value={SAME}>{t("settings.role.same", { name: dhcp?.label ?? "DHCP" })}</option>}
        {kinds.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
        <option value={NONE}>{t(role === "dhcp" ? "settings.role.none" : "settings.role.noneDns")}</option>
      </SelectField>
      {role === "dhcp" && switched && (
        <div className="note note--warn">
          {lost && <><b>{t("settings.role.lose", { name: spec?.label ?? "", what: lost })}</b> </>}
          {t("settings.role.dryAfter")}
          {/* The DHCP provider can serve DHCP itself: the backend asks it and refuses to switch away while it serves. */}
          {hasCapability(features, "dhcp", "dhcp_server") && <> {t("settings.role.serving", { name: view?.label ?? "" })}</>}
        </div>
      )}
      {selected === SAME && <p>{t("settings.role.sameText", { name: dhcp?.label ?? "DHCP" })}</p>}
      {spec && selected !== SAME && (
        <Form
          key={`${spec.kind}-${round}`}
          schema={spec.schema}
          secretFields={spec.secret_fields}
          value={{ ...base, ...config }}
          savedSecrets={spec.secret_fields.filter((name) => base[name] === true)}
          onChange={(next) => setPatch((p) => ({ ...p, ...next }))}
          again={moved && t("settings.secret.again")}
        />
      )}
      {view && (
        <div className="acts2">
          <FormBtn busy={test?.busy} disabled={dirty} onClick={() => void runTest()}>{t("settings.test")}</FormBtn>
          <small aria-live="polite" className={test?.bad ? "err" : undefined}>{dirty ? t("settings.testAfterSave") : (test?.text ?? t("settings.testHint"))}</small>
        </div>
      )}
    </Block>
  );
}
