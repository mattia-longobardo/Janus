"use client";

import Link from "next/link";

import { HoursBlock } from "@/components/devices/info-parts";
import { useAccessChoices, useAccessForm } from "@/components/devices/use-access";
import { Btn, Field, LinkBtn, SelectField } from "@/components/kit/basics";
import { Card } from "@/components/kit/page";
import { Note } from "@/components/kit/states";
import { ApproveForm } from "@/components/pending/approve-form";
import { useCanEdit } from "@/lib/can-edit";
import { rangeText } from "@/lib/devices";
import { useT } from "@/lib/i18n";
import type { Access, Device, Group } from "@/lib/types";

/** Group, access, reserved IP and access hours; a guest or a device not approved yet has its own way in. */
export function AccessCard({ device, groups, group }: { device: Device; groups: readonly Group[]; group: Group | undefined }) {
  const t = useT();
  if (device.access === "guest") return <Card title={t("common.access")} foot={<LinkBtn size="sm" href="/guests">{t("devices.openGuests")}</LinkBtn>}><p className="card__b">{t("devices.accessGuest")}</p></Card>;
  if (device.access === "pending") return <Card title={t("common.access")} foot={<LinkBtn size="sm" kind="primary" href={`/pending#${device.id}`}>{t("devices.approve")}</LinkBtn>}><p className="card__b">{t("devices.accessPending")}</p></Card>;
  if (device.access === "blocked" && device.group_id === null) {
    return <Card title={t("common.access")}><p className="card__b">{t("devices.accessNoGroup")}</p><ApproveForm device={device} onDone={() => {}} /></Card>;
  }
  return (
    <Card title={t("common.access")}>
      <AccessForm device={device} groups={groups} />
      {group && (group.access_hours
        ? <HoursBlock device={device} group={group} />
        : <p className="card__f">{t("devices.hoursAlways")} <Link href={`/groups?edit=${group.id}`}>{t("devices.hoursInGroup")}</Link></p>)}
    </Card>
  );
}

function AccessForm({ device, groups }: { device: Device; groups: readonly Group[] }) {
  const t = useT();
  const canEdit = useCanEdit();
  const form = useAccessForm(device);
  const choices = useAccessChoices(device);
  const { value } = form;
  const group = groups.find((g) => g.id === value.group_id);
  return (
    <form className="acc" onSubmit={(e) => { e.preventDefault(); void form.submit(); }} noValidate>
      <div className="fgrid">
        <SelectField label={t("common.group")} value={value.group_id ?? ""} onChange={(e) => form.setGroup(Number(e.target.value))}>
          {value.group_id === null && <option value="" disabled>{t("devices.noGroup")}</option>}
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </SelectField>
        <SelectField label={t("common.access")} value={value.access} onChange={(e) => form.change({ access: e.target.value as Access })}>
          {choices.map((a) => <option key={a} value={a}>{t(`common.access.${a}`)}</option>)}
        </SelectField>
        <Field className="full" label={t("devices.reservedIp")} hint={value.static_ip.trim() ? group && t("pending.ipHint", { group: group.name, range: rangeText(group) }) : t("devices.dynamicHint")}>
          {(a) => (
            <span className="withbtn">
              <input className="input num" inputMode="decimal" autoComplete="off" value={value.static_ip} disabled={!canEdit} {...a} onChange={(e) => form.change({ static_ip: e.target.value })} />
              <button type="button" className="xb" disabled={value.group_id === null || !canEdit} onClick={() => void form.firstFree()}>{t("pending.firstFree")}</button>
            </span>
          )}
        </Field>
      </div>
      {form.error && <Note tone="down">{form.error}</Note>}
      {form.dirty && (
        <div className="acc__f">
          <Btn kind="ghost" size="sm" onClick={form.reset}>{t("common.cancel")}</Btn>
          <Btn kind="primary" size="sm" type="submit" write busy={form.busy}>{t("common.save")}</Btn>
        </div>
      )}
    </form>
  );
}
