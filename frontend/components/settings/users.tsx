"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { Btn, SelectField, TextField } from "@/components/kit/basics";
import { Modal, useDialogs } from "@/components/kit/dialogs";
import { NOW } from "@/components/settings/form";
import { Fold, FormBtn } from "@/components/settings/parts";
import { translateBackend } from "@/lib/backend-text";
import { authClient } from "@/lib/auth/client";
import { canRemoveOrDemote } from "@/lib/auth/last-admin";
import { useT, type T } from "@/lib/i18n";

export const MIN_PASSWORD = 12;
export type Account = { id: string; name: string; role?: string | null; source?: string | null };
export type AuthFailure = { code?: string; message?: string } | null | undefined;

/** Why better-auth refused, in the UI language when we know the reason. */
export function authFailure(error: AuthFailure, t: T): string {
  const code = error?.code ?? "";
  if (/ALREADY/.test(code)) return t("settings.err.taken");
  if (code === "INVALID_PASSWORD") return t("settings.err.password");
  if (code === "PASSWORD_TOO_SHORT") return t("settings.err.short");
  if (error?.message === "cannot remove the last admin") return t("settings.err.lastAdmin");
  return translateBackend(error?.message ?? code, t);
}

/** Users act at once: nothing here waits for the save bar. */
export function UsersPart({ selfId }: { selfId: string }) {
  const t = useT();
  const { confirm, toast } = useDialogs();
  const [users, setUsers] = useState<Account[]>([]);
  const [resetting, setResetting] = useState<Account>();

  const load = useCallback(async () => {
    const res = await authClient.admin.listUsers({ query: { limit: 200 } });
    if (res.error) toast(authFailure(res.error, t));
    else setUsers((res.data?.users ?? []) as Account[]);
  }, [t, toast]);
  useEffect(() => { void load(); }, [load]);

  async function run(action: () => Promise<{ error?: AuthFailure }>, done: string): Promise<boolean> {
    const res = await action();
    if (res.error) {
      toast(t("common.changeFailed", { reason: authFailure(res.error, t) }));
      return false;
    }
    toast(done);
    await load();
    return true;
  }

  async function changeRole(u: Account) {
    const demote = u.role === "admin";
    const ok = await confirm({
      title: t(demote ? "settings.makeUserTitle" : "settings.makeAdminTitle", { name: u.name }),
      text: t(demote ? "settings.makeUserText" : "settings.makeAdminText"),
      action: t(demote ? "settings.makeUser" : "settings.makeAdmin"),
    });
    if (ok) await run(() => authClient.admin.setRole({ userId: u.id, role: demote ? "user" : "admin" }), t("settings.roleChanged", { name: u.name }));
  }

  async function remove(u: Account) {
    if (await confirm({ title: t("settings.deleteTitle", { name: u.name }), text: t("settings.noUndo"), action: t("common.delete"), danger: true })) {
      await run(() => authClient.admin.removeUser({ userId: u.id }), t("settings.deleted", { name: u.name }));
    }
  }

  return (
    <div {...NOW}>
      <div className="blk"><h3>{t("settings.users")}</h3></div>
      <div className="accs">
        {users.map((u) => {
          const me = u.id === selfId;
          const oidc = u.source === "oidc";
          const admin = u.role === "admin";
          const locked = me || !canRemoveOrDemote(u, users);
          return (
            <Fold key={u.id} title={me ? t("settings.you", { name: u.name }) : u.name} sub={t(oidc ? "settings.oidcUser" : "settings.localUser")} tags={<span className="tg3">{t(admin ? "settings.admin" : "settings.user")}</span>}>
              {me && <p className="note">{t(oidc ? "settings.selfNoteOidc" : "settings.selfNote")}</p>}
              <div className="acts2">
                <FormBtn disabled={oidc || me} aria-label={`${t("settings.resetPassword")}: ${u.name}`} onClick={() => setResetting(u)}>{t("settings.resetPassword")}</FormBtn>
                <FormBtn disabled={locked} aria-label={`${t(admin ? "settings.makeUser" : "settings.makeAdmin")}: ${u.name}`} onClick={() => void changeRole(u)}>{t(admin ? "settings.makeUser" : "settings.makeAdmin")}</FormBtn>
                <FormBtn tone="d" disabled={locked} aria-label={`${t("common.delete")}: ${u.name}`} onClick={() => void remove(u)}>{t("common.delete")}</FormBtn>
              </div>
              {oidc && <p className="note">{t("settings.oidcUserNote")}</p>}
            </Fold>
          );
        })}
        <CreateUser run={run} />
      </div>
      {resetting && <ResetPassword user={resetting} run={run} onClose={() => setResetting(undefined)} />}
    </div>
  );
}

type Run = (action: () => Promise<{ error?: AuthFailure }>, done: string) => Promise<boolean>;

function CreateUser({ run }: { run: Run }) {
  const t = useT();
  const [round, setRound] = useState(0);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    // Sign-in looks names up in lower case.
    const name = String(form.get("username")).trim().toLowerCase();
    const ok = await run(
      () => authClient.admin.createUser({
        email: `${name}@local.invalid`, password: String(form.get("password")), name, role: String(form.get("role")) as "user", data: { username: name, source: "local" },
      }),
      t("settings.userCreated", { name }),
    );
    if (ok) setRound((n) => n + 1);
  }
  return (
    <Fold key={round} title={t("settings.createUser")} sub={t("settings.createUserText")}>
      <form className="fgrid" onSubmit={(e) => void submit(e)}>
        <TextField label={t("settings.username")} hint={t("auth.usernameHint")} name="username" required minLength={3} maxLength={30} pattern="[A-Za-z0-9_.]+" autoComplete="off" autoCapitalize="off" spellCheck={false} />
        <TextField label={t("auth.password")} hint={t("settings.passwordHint", { n: MIN_PASSWORD })} name="password" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" />
        <SelectField label={t("settings.role")} hint={t("settings.makeUserText")} name="role" defaultValue="user">
          <option value="user">{t("settings.user")}</option>
          <option value="admin">{t("settings.admin")}</option>
        </SelectField>
        <div className="acts2 full"><FormBtn tone="p" type="submit">{t("settings.createUser")}</FormBtn></div>
      </form>
    </Fold>
  );
}

function ResetPassword({ user, run, onClose }: { user: Account; run: Run; onClose: () => void }) {
  const t = useT();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const newPassword = String(new FormData(e.currentTarget).get("password"));
    if (await run(() => authClient.admin.setUserPassword({ userId: user.id, newPassword }), t("settings.passwordSet", { name: user.name }))) onClose();
  }
  return (
    <Modal title={t("settings.resetTitle", { name: user.name })} onClose={onClose} footer={<>
      <Btn onClick={onClose}>{t("common.cancel")}</Btn>
      <Btn kind="primary" type="submit" form="reset-password">{t("settings.setPassword")}</Btn>
    </>}>
      <p>{t("settings.resetText")}</p>
      <form id="reset-password" className="cfm__b" onSubmit={(e) => void submit(e)}>
        <TextField label={t("settings.newPassword")} hint={t("settings.passwordHint", { n: MIN_PASSWORD })} name="password" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" />
      </form>
    </Modal>
  );
}

export function MyPassword() {
  const t = useT();
  const { toast } = useDialogs();
  const [error, setError] = useState<string>();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const res = await authClient.changePassword({ currentPassword: String(data.get("current")), newPassword: String(data.get("next")), revokeOtherSessions: true });
    setError(res.error ? authFailure(res.error, t) : undefined);
    if (res.error) return;
    form.reset();
    toast(t("settings.passwordChanged"));
  }
  return (
    <div className="blk" {...NOW}>
      <h3>{t("settings.yourPassword")}</h3>
      {error && <p className="note note--down" role="alert">{t("common.changeFailed", { reason: error })}</p>}
      {/* Allowed to a read-only account too: it is their own password. */}
      <form className="fgrid" onSubmit={(e) => void submit(e)}>
        <TextField write={false} label={t("settings.currentPassword")} name="current" type="password" required autoComplete="current-password" />
        <TextField write={false} label={t("settings.newPassword")} hint={t("settings.newPasswordHint", { n: MIN_PASSWORD })} name="next" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" />
        <div className="acts2 full"><FormBtn write={false} type="submit">{t("settings.changePassword")}</FormBtn></div>
      </form>
    </div>
  );
}
