"use client";

import { GuestExpiry } from "@/components/guests/expiry";
import { Btn, Field, SelectField, TextField } from "@/components/kit/basics";
import { Note } from "@/components/kit/states";
import { useApproval, type Choice } from "@/components/pending/use-approval";
import { useCanEdit } from "@/lib/can-edit";
import { useDeviceActions } from "@/lib/device-actions";
import { rangeText } from "@/lib/devices";
import { useT } from "@/lib/i18n";
import type { Device, GuestRules } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

/**
 * Name, group, access and address of a device, then Approve or Block. `onDone` runs after either one worked; the
 * lists reload on their own.
 */
export function ApproveForm({ device, onDone, onCancel }: { device: Device; onDone: () => void; onCancel?: () => void }) {
  const t = useT();
  const canEdit = useCanEdit();
  const form = useApproval(device, onDone);
  const { block } = useDeviceActions();
  const guest = form.access === "guest";
  const rules = useResource<GuestRules>(guest ? "/guests/settings" : null).data;
  const error = (field: string) => (form.problem?.field === field ? form.problem.text : undefined);

  return (
    <form className="approve" onSubmit={(e) => { e.preventDefault(); void form.approve(); }} noValidate>
      <div className="fgrid">
        <TextField label={t("common.name")} value={form.name} maxLength={64} placeholder={t("pending.namePlaceholder")} autoComplete="off" error={error("name")} onChange={(e) => form.setName(e.target.value)} />
        <SelectField label={t("common.access")} value={form.access} onChange={(e) => form.setAccess(e.target.value as Choice)}>
          {form.choices.map((c) => <option key={c} value={c}>{t(`common.access.${c}`)}</option>)}
        </SelectField>
        {!guest && (
          <>
            <SelectField label={t("common.group")} value={form.groupId ?? ""} error={error("group")} onChange={(e) => form.setGroupId(Number(e.target.value))}>
              <option value="" disabled>{t("pending.chooseGroup")}</option>
              {form.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </SelectField>
            <Field label={t("pending.ip")} error={error("ip")} hint={form.group ? t("pending.ipHint", { group: form.group.name, range: rangeText(form.group) }) : t("pending.ipHintNone")}>
              {(a) => (
                <span className="withbtn">
                  <input className="input num" inputMode="decimal" autoComplete="off" placeholder={t("pending.ipPlaceholder")} value={form.ip} disabled={!canEdit} {...a} onChange={(e) => form.setIp(e.target.value)} />
                  <button type="button" className="xb" disabled={form.groupId === null || !canEdit} onClick={() => void form.firstFree()}>{t("pending.firstFree")}</button>
                </span>
              )}
            </Field>
          </>
        )}
        {guest && (
          <div className="fld full">
            <span>{t("guests.duration")}</span>
            <GuestExpiry rules={rules} onChange={form.setExpiry} />
            <small>{t("pending.guestHint")}</small>
          </div>
        )}
      </div>
      {error("form") && <Note tone="down">{error("form")}</Note>}
      <div className="approve__f">
        {onCancel && <Btn kind="ghost" onClick={onCancel}>{t("common.cancel")}</Btn>}
        {device.access !== "blocked" && <Btn kind="danger" write disabled={form.busy} onClick={() => void block([device]).then((done) => done && onDone())}>{t("common.block")}</Btn>}
        <Btn kind="primary" type="submit" write busy={form.busy}>{t(guest ? "pending.approveGuest" : "common.approve")}</Btn>
      </div>
    </form>
  );
}
