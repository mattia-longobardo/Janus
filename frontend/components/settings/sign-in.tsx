"use client";

import { useRef, useState } from "react";

import { Field, Status, Switch, TextField } from "@/components/kit/basics";
import { Loaded, Skeleton } from "@/components/kit/states";
import { PartError, useFormPart } from "@/components/settings/form";
import { Block, Fold, FormBtn, sameUrl, SecretField } from "@/components/settings/parts";
import { MyPassword, UsersPart, type Account } from "@/components/settings/users";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth/client";
import { useCanEdit } from "@/lib/can-edit";
import { useT } from "@/lib/i18n";
import type { AuthProvider, AuthSettings } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

/** `saved`: the provider as the server knows it, absent for a new one. `secret`: see SecretField. */
type Draft = Omit<AuthProvider, "source" | "client_secret"> & { key: number; secret?: string; saved?: AuthProvider };

/** Sign-in and users. `unreachable`: names of the OIDC providers that do not answer now (from the server). */
export function SignInSection({ unreachable = [] }: { unreachable?: string[] }) {
  const t = useT();
  const { data } = authClient.useSession();
  const canEdit = useCanEdit();
  const user = data?.user as Account | undefined;
  if (!user) return <Skeleton rows={3} />;
  return (
    <>
      {canEdit && user.role === "admin" ? <><UsersPart selfId={user.id} /><OidcPart unreachable={unreachable} /></> : <Block><p>{t("settings.adminOnly")}</p></Block>}
      {user.source === "local" ? <MyPassword /> : <Block title={t("settings.yourPassword")}><p>{t("settings.oidcPassword")}</p></Block>}
    </>
  );
}

function OidcPart({ unreachable }: { unreachable: string[] }) {
  const { data, error, reload, setData } = useResource<AuthSettings>("/settings/auth");
  return <Loaded data={data} error={error} onRetry={reload} rows={3}>{(view) => <OidcForm view={view} onSaved={setData} unreachable={unreachable} />}</Loaded>;
}

const wire = ({ key: _key, saved: _saved, secret, ...p }: Draft) => ({ ...p, ...(secret !== undefined ? { client_secret: secret } : {}) });

function OidcForm({ view, onSaved, unreachable }: { view: AuthSettings; onSaved: (view: AuthSettings) => void; unreachable: string[] }) {
  const t = useT();
  const nextKey = useRef(0);
  const adopt = (list: AuthProvider[]): Draft[] => list.map((p) => {
    const { source: _source, client_secret: _set, ...rest } = p;
    return { ...rest, key: nextKey.current++, saved: p };
  });
  const [allowed, setAllowed] = useState<string>();
  const [drafts, setDrafts] = useState<Draft[]>();
  const [first] = useState(() => adopt(view.providers));
  const list = drafts ?? first;
  const edited = (d: Draft) => !d.saved || d.secret !== undefined || Object.entries(wire(d)).some(([k, v]) => d.saved![k as keyof AuthProvider] !== v);
  const removed = view.providers.length - list.filter((d) => d.saved).length;
  const emails = allowed !== undefined && allowed !== view.allowed_emails;

  const error = useFormPart("users", {
    changes: Number(emails) + removed + list.filter(edited).length,
    save: async () => {
      const next = await api.put<AuthSettings>("/settings/auth", { allowed_emails: allowed ?? view.allowed_emails, providers: list.map(wire) });
      onSaved(next);
      setAllowed(undefined);
      setDrafts(adopt(next.providers));
    },
    reset: () => { setAllowed(undefined); setDrafts(adopt(view.providers)); },
  });

  const patch = (key: number, change: Partial<Draft>) => setDrafts(list.map((d) => (d.key === key ? { ...d, ...change } : d)));
  const add = () => setDrafts([...list, { key: nextKey.current++, id: "", name: "", discovery_url: "", client_id: "", scopes: "openid email profile", enabled: true }]);

  return (
    <>
      <Block title={t("settings.oidcWho")}>
        <PartError id="users" error={error} />
        <Field label={t("settings.allowed")} hint={t("settings.allowedHint")}>
          {(a) => <textarea className="input" rows={3} spellCheck={false} autoCapitalize="off" value={allowed ?? view.allowed_emails} onChange={(e) => setAllowed(e.target.value)} {...a} />}
        </Field>
      </Block>
      <div className="blk"><h3>{t("settings.oidc")}</h3>{list.length === 0 && <p>{t("settings.oidcNone")}</p>}</div>
      <div className="accs">
        {list.map((d) => <ProviderFold key={d.key} draft={d} down={Boolean(d.saved?.enabled && unreachable.includes(d.saved.name))} onChange={(change) => patch(d.key, change)} onRemove={() => setDrafts(list.filter((x) => x.key !== d.key))} />)}
      </div>
      <Block><div className="acts2"><FormBtn onClick={add}>{t("settings.oidcAdd")}</FormBtn></div></Block>
    </>
  );
}

function ProviderFold({ draft: d, down, onChange, onRemove }: { draft: Draft; down: boolean; onChange: (change: Partial<Draft>) => void; onRemove: () => void }) {
  const t = useT();
  const state = !d.saved ? null : !d.saved.enabled ? <Status state="off">{t("settings.oidcOff")}</Status>
    : down ? <Status state="down">{t("settings.oidcDown")}</Status> : <Status state="ok">{t("settings.oidcOn")}</Status>;
  const text = (key: "id" | "name" | "discovery_url" | "client_id" | "scopes") => ({
    value: d[key], required: true, spellCheck: false, autoCapitalize: "off", onChange: (e: { target: { value: string } }) => onChange({ [key]: e.target.value }),
  });
  return (
    <Fold title={d.name || t("settings.oidcNew")} sub={d.id || t("settings.oidcToSet")} tags={state} open={!d.saved}>
      {down && <p className="note note--down"><b>{t("settings.oidcDownTitle")}</b> {t("settings.oidcDownText")}</p>}
      <div className="fgrid">
        <TextField label={t("settings.oidcId")} hint={t("settings.oidcIdHint")} pattern="[a-z0-9\-]{2,32}" {...text("id")} />
        <TextField label={t("settings.oidcName")} {...text("name")} autoCapitalize="words" />
        <TextField label={t("settings.oidcUrl")} hint={t("settings.oidcUrlHint")} fieldClass="full" type="url" className="num" {...text("discovery_url")} />
        <TextField label={t("settings.oidcClient")} {...text("client_id")} />
        <SecretField label={t("settings.oidcSecret")} isSet={Boolean(d.saved?.client_secret)} value={d.secret} onChange={(secret) => onChange({ secret })} again={!sameUrl(d.discovery_url, d.saved?.discovery_url) && t("settings.oidcSecretAgain")} />
        <TextField label={t("settings.oidcScopes")} hint={t("settings.oidcScopesHint")} {...text("scopes")} />
      </div>
      {d.id && <p className="fld"><span>{t("settings.oidcCallback")}</span><code suppressHydrationWarning>{`${typeof location === "undefined" ? "" : location.origin}/api/auth/callback/${d.id}`}</code></p>}
      <Switch label={t("settings.oidcEnabled")} checked={d.enabled} onChange={(enabled) => onChange({ enabled })} />
      <div className="acts2"><FormBtn tone="d" onClick={onRemove}>{t("settings.oidcRemove")}</FormBtn></div>
    </Fold>
  );
}
