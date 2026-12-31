"use client";

import { useActionState, useState, type FormEvent } from "react";

import { ProblemBanner, ProviderButtons, type LoginProvider } from "@/app/login/login-form";
import type { LoginProblem } from "@/app/login/problem";
import { createFirstAdmin, type SetupState } from "@/app/setup/actions";
import { MIN_PASSWORD, USERNAME_RE } from "@/app/setup/rules";
import { AuthFrame } from "@/components/auth-frame";
import { Banner } from "@/components/kit/states";
import { PasswordField } from "@/components/password-field";
import { useT } from "@/lib/i18n";

export function SetupForm({ providers, unreachable }: { providers: LoginProvider[]; unreachable: string[] }) {
  const t = useT();
  const [state, action, pending] = useActionState<SetupState, FormData>(createFirstAdmin, { error: null });
  const [problem, setProblem] = useState<LoginProblem | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [tried, setTried] = useState(false);

  const missing = MIN_PASSWORD - password.length;
  const badUsername = (tried || state.error === "username") && !USERNAME_RE.test(username.trim().toLowerCase());
  const badPassword = tried && missing > 0;
  const different = confirm !== password && (tried || confirm.length >= password.length) && confirm !== "";
  const noConfirm = tried && confirm === "";

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    setTried(true);
    const ok = USERNAME_RE.test(username.trim().toLowerCase()) && missing <= 0 && confirm === password;
    if (ok) return;
    e.preventDefault();
    const form = e.currentTarget;
    window.setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  }

  return (
    <AuthFrame title={t("auth.setup")}>
      {state.error === "server" && <Banner title={t("auth.serverTitle")}>{t("auth.serverText")}</Banner>}
      {problem && <ProblemBanner problem={problem} />}
      <h1>{t("auth.setupTitle")}</h1>
      <p className="lead">{t("auth.setupLead")}</p>
      <form action={action} onSubmit={onSubmit} noValidate>
        <label className="fld">
          <span>{t("auth.username")}</span>
          <input className="input" name="username" autoComplete="username" autoCapitalize="off" spellCheck={false} required value={username} onChange={(e) => setUsername(e.target.value)} aria-invalid={badUsername || undefined} aria-describedby="username-hint" />
          <small id="username-hint" className={badUsername ? "err" : undefined}>{t("auth.usernameHint")}</small>
        </label>
        <PasswordField
          label={t("auth.password")} name="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} invalid={badPassword}
          tone={badPassword ? "err" : missing <= 0 ? "ok-t" : undefined}
          hint={!password ? t("auth.passwordHint", { n: MIN_PASSWORD }) : missing > 0 ? t("auth.passwordMissing", { n: missing }) : t("auth.passwordOk")}
        />
        <PasswordField
          label={t("auth.repeat")} name="confirm" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} invalid={different || noConfirm} tone="err"
          hint={different ? t("auth.repeatDifferent") : noConfirm ? t("auth.repeatMissing") : ""}
        />
        <button className="xb xb--p go" type="submit" disabled={pending}>{t("auth.createAdmin")}</button>
      </form>
      <ProviderButtons providers={providers} unreachable={unreachable} callbackUrl="/" disabled={pending} onProblem={setProblem} />
      {providers.length + unreachable.length > 0 && <p className="note">{t("auth.setupProvider")}</p>}
    </AuthFrame>
  );
}
