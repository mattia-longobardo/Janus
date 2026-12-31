"use client";

import { useState } from "react";

import { GuestExpiry } from "@/components/guests/expiry";
import { useNewGuest, type GuestsState } from "@/components/guests/use-guests";
import { Btn, TextField } from "@/components/kit/basics";
import { Note } from "@/components/kit/states";
import { useT } from "@/lib/i18n";
import type { ExpiryInput, Guest, GuestRules } from "@/lib/types";

const MAC_EXAMPLE = "00:00:5E:00:53:01";

/** New guest: a card on desktop, a sheet on the phone. */
export function NewGuestForm({ rules, onDone, onCancel }: { rules?: GuestRules; onDone: () => void; onCancel?: () => void }) {
  const t = useT();
  const form = useNewGuest(onDone);
  return (
    <form className="guest-form" onSubmit={(e) => { e.preventDefault(); void form.save(); }}>
      <TextField label={t("guests.mac")} className="num" required spellCheck={false} autoCapitalize="off" autoComplete="off" autoFocus placeholder={MAC_EXAMPLE} hint={t("guests.macHint")} value={form.mac} onChange={(e) => form.setMac(e.target.value)} />
      <TextField label={t("common.name")} required maxLength={64} autoComplete="off" placeholder={t("guests.namePlaceholder")} value={form.name} onChange={(e) => form.setName(e.target.value)} />
      <div className="fld full"><span aria-hidden="true">{t("guests.duration")}</span><GuestExpiry rules={rules} onChange={form.setExpiry} /></div>
      {form.error && <Note tone="down">{form.error}</Note>}
      <div className="guest-form__f">
        {onCancel && <Btn kind="ghost" onClick={onCancel}>{t("common.cancel")}</Btn>}
        <Btn kind="primary" type="submit" write busy={form.busy}>{t("guests.save")}</Btn>
      </div>
    </form>
  );
}

/** New expiry of a guest; nothing is sent until one is chosen. */
export function ExpiryForm({ guest, state, onDone, onCancel }: { guest: Guest; state: Pick<GuestsState, "rules" | "setExpiry">; onDone: () => void; onCancel?: () => void }) {
  const t = useT();
  const [expiry, setExpiry] = useState<ExpiryInput>({});
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const ok = await state.setExpiry(guest, expiry);
    setBusy(false);
    if (ok) onDone();
  }
  return (
    <div className="expiry-form">
      <GuestExpiry value={guest} rules={state.rules} onChange={setExpiry} />
      <span className="sp" />
      {onCancel && <Btn kind="ghost" size="sm" onClick={onCancel}>{t("common.cancel")}</Btn>}
      <Btn kind="primary" size="sm" write busy={busy} disabled={Object.keys(expiry).length === 0} onClick={() => void save()}>{t("guests.saveExpiry")}</Btn>
    </div>
  );
}
