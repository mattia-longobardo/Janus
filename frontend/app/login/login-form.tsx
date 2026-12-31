"use client";

import { useState, type FormEvent } from "react";

import { Banner } from "@/components/kit/states";
import { PasswordField } from "@/components/password-field";
import type { LoginProblem } from "@/app/login/problem";
import { safeCallbackUrl } from "@/lib/auth/callback-url";
import { authClient } from "@/lib/auth/client";
import { useT, type T } from "@/lib/i18n";

export type LoginProvider = { id: string; name: string };
/** better-auth's own limit window, when the answer does not say how long to wait. */
const RETRY_S = 10;

function words(problem: LoginProblem, t: T): { title: string; text: string } {
  switch (problem.kind) {
    case "wrong": return { title: t("auth.wrongTitle"), text: t("auth.wrongText") };
    case "denied": return { title: t("auth.deniedTitle"), text: t("auth.deniedText") };
    case "rate": return { title: t("auth.rateTitle"), text: t("auth.rateText", { n: problem.seconds }) };
    case "provider": return { title: t("auth.providerDown", { name: problem.name }), text: t("auth.providerDownRetry") };
    case "unavailable": return { title: t("auth.unavailableTitle"), text: t("auth.unavailableText") };
  }
}

export function ProblemBanner({ problem }: { problem: LoginProblem }) {
  const { title, text } = words(problem, useT());
  return <Banner title={title}>{text}</Banner>;
}

export function LoginForm({ providers, unreachable = [], problem: first = null, callbackUrl }: {
  providers: LoginProvider[]; unreachable?: string[]; problem?: LoginProblem | null; callbackUrl?: string;
}) {
  const t = useT();
  const target = safeCallbackUrl(callbackUrl);
  const [problem, setProblem] = useState(first);
  const [busy, setBusy] = useState(false);

  async function onPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setProblem(null);
    let seconds = RETRY_S;
    try {
      const { error } = await authClient.signIn.username(
        { username: String(form.get("username") ?? ""), password: String(form.get("password") ?? "") },
        { onError: ({ response }) => { seconds = Number(response.headers.get("X-Retry-After")) || RETRY_S; } },
      );
      if (!error) return window.location.assign(target);
      if (error.status === 429) setProblem({ kind: "rate", seconds });
      else setProblem({ kind: error.status >= 500 ? "unavailable" : "wrong" });
    } catch {
      setProblem({ kind: "unavailable" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {problem && <ProblemBanner problem={problem} />}
      <h1>{t("auth.signIn")}</h1>
      <p className="lead">{t("auth.lead")}</p>
      <form onSubmit={onPassword}>
        <label className="fld">
          <span>{t("auth.username")}</span>
          <input className="input" name="username" autoComplete="username" autoCapitalize="off" spellCheck={false} required />
        </label>
        <PasswordField label={t("auth.password")} name="password" autoComplete="current-password" />
        <button className="xb xb--p go" type="submit" disabled={busy}>{t("auth.signIn")}</button>
      </form>
      <ProviderButtons providers={providers} unreachable={unreachable} callbackUrl={target} disabled={busy} onProblem={setProblem} />
    </>
  );
}

/** One button per OIDC provider that answers; one that does not becomes a line of text, so its absence is explained. */
export function ProviderButtons({ providers, unreachable = [], callbackUrl, disabled = false, onProblem }: {
  providers: LoginProvider[]; unreachable?: string[]; callbackUrl?: string; disabled?: boolean; onProblem: (problem: LoginProblem | null) => void;
}) {
  const t = useT();
  const target = safeCallbackUrl(callbackUrl);
  const [busy, setBusy] = useState(false);
  if (!providers.length && !unreachable.length) return null;

  async function onProvider(provider: LoginProvider) {
    setBusy(true);
    onProblem(null);
    try {
      const { error } = await authClient.signIn.social({ provider: provider.id, callbackURL: target });
      if (error) onProblem({ kind: "provider", name: provider.name });
    } catch {
      onProblem({ kind: "provider", name: provider.name });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="or"><span>{t("auth.or")}</span></p>
      <div className="idp">
        {providers.map((p) => (
          <button key={p.id} type="button" className="xb" disabled={disabled || busy} onClick={() => onProvider(p)}>{t("auth.signInWith", { name: p.name })}</button>
        ))}
        {unreachable.map((name) => (
          <p key={name} className="idp__off"><b>{t("auth.providerDown", { name })}</b><span>{t("auth.providerDownText")}</span></p>
        ))}
      </div>
    </>
  );
}
