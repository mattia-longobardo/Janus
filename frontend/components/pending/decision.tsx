"use client";

import { GuestExpiry } from "@/components/guests/expiry";
import { Field, RadioGroup, TextField } from "@/components/kit/basics";
import type { Choice, useApproval } from "@/components/pending/use-approval";
import { useCanEdit } from "@/lib/can-edit";
import { colorProps } from "@/lib/colors";
import { rangeText } from "@/lib/devices";
import { useT } from "@/lib/i18n";
import type { GuestRules } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

/** Phone: name, group chips, access and address of the request on screen. The buttons are in the action bar. */
export function Decision({ form }: { form: ReturnType<typeof useApproval> }) {
  const t = useT();
  const canEdit = useCanEdit();
  const guest = form.access === "guest";
  const rules = useResource<GuestRules>(guest ? "/guests/settings" : null).data;
  const error = (field: string) => (form.problem?.field === field ? form.problem.text : undefined);
  return (
    <div className="card decision">
      <TextField label={t("common.name")} value={form.name} maxLength={64} placeholder={t("pending.namePlaceholder")} autoComplete="off" enterKeyHint="done" error={error("name")} onChange={(e) => form.setName(e.target.value)} />
      <div className="fld">
        <span aria-hidden="true">{t("common.access")}</span>
        <RadioGroup<Choice> label={t("common.access")} className="seg" value={form.access} onChange={form.setAccess} options={form.choices.map((c) => ({ value: c, label: t(`common.access.${c}`) }))} />
        <small>{t(`common.accessHint.${form.access}`)}</small>
      </div>
      {guest ? (
        <div className="fld"><span aria-hidden="true">{t("guests.duration")}</span><GuestExpiry rules={rules} onChange={form.setExpiry} /></div>
      ) : (
        <>
          <div className="fld">
            <span aria-hidden="true">{t("common.group")}</span>
            <RadioGroup
              label={t("common.group")}
              className="chips chips--wrap"
              value={form.groupId === null ? null : String(form.groupId)}
              onChange={(v) => form.setGroupId(Number(v))}
              options={form.groups.map((g) => ({ value: String(g.id), label: g.name }))}
              render={(o) => ({ props: { className: "chip", ...colorProps(form.groups.find((g) => String(g.id) === o.value)?.color) }, children: <><span className="sw" aria-hidden="true" />{o.label}</> })}
            />
            {error("group") && <small className="err" role="alert">{error("group")}</small>}
          </div>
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
    </div>
  );
}
