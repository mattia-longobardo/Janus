"use client";

import { useState, type FormEvent } from "react";

import { nextFreeIp, useSaveDevice } from "@/components/devices/use-device";
import { useAccessRows } from "@/components/devices/use-access";
import { Btn, Field, TextField } from "@/components/kit/basics";
import { Modal, Sheet } from "@/components/kit/dialogs";
import { Note } from "@/components/kit/states";
import { errorText } from "@/lib/api";
import { rangeText } from "@/lib/devices";
import { useT } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";
import type { Device, Group } from "@/lib/types";

/** New name: a small dialog on desktop, a sheet on the phone. */
export function RenameDialog({ device, onClose }: { device: Device; onClose: () => void }) {
  const t = useT();
  const phone = usePhone();
  const save = useSaveDevice(device);
  const [name, setName] = useState(device.name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const next = name.trim();
    if (!next) return;
    if (next === device.name) return onClose();
    setBusy(true);
    const failed = await save({ name: next }, t("devices.done.renamed", { name: next }));
    setBusy(false);
    if (failed) setError(failed);
    else onClose();
  }
  const field = <TextField label={t("common.name")} value={name} maxLength={64} required autoFocus autoComplete="off" error={error} onChange={(e) => setName(e.target.value)} />;
  const button = <Btn kind="primary" type="submit" write busy={busy} disabled={!name.trim()}>{t("common.save")}</Btn>;
  const title = t("devices.renameTitle", { name: device.name });
  if (phone) return <Sheet title={title} onClose={onClose}><form className="sheet__b dform" onSubmit={submit}>{field}{button}</form></Sheet>;
  return <Modal title={title} onClose={onClose}><form className="dform" onSubmit={submit}>{field}<div className="cfm__f"><Btn onClick={onClose}>{t("common.cancel")}</Btn>{button}</div></form></Modal>;
}

/** Phone: another reserved address in the range of the group. */
export function IpSheet({ device, group, onClose }: { device: Device; group: Group; onClose: () => void }) {
  const t = useT();
  const { setIp } = useAccessRows(device);
  const [ip, change] = useState(device.static_ip ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function firstFree() {
    try {
      const free = await nextFreeIp(group.id, device.id);
      setError(free ? null : t("pending.noFreeIp"));
      if (free) change(free);
    } catch (err) {
      setError(errorText(err, t));
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (ip.trim() === device.static_ip) return onClose();
    setBusy(true);
    const failed = await setIp(ip.trim());
    setBusy(false);
    if (failed) setError(failed);
    else onClose();
  }
  return (
    <Sheet title={t("devices.changeIp")} onClose={onClose}>
      <form className="sheet__b dform" onSubmit={submit} noValidate>
        <Field label={t("devices.reservedIp")} hint={t("pending.ipHint", { group: group.name, range: rangeText(group) })}>
          {(a) => (
            <span className="withbtn">
              <input className="input num" inputMode="decimal" autoComplete="off" value={ip} {...a} onChange={(e) => change(e.target.value)} />
              <button type="button" className="xb" onClick={() => void firstFree()}>{t("pending.firstFree")}</button>
            </span>
          )}
        </Field>
        {error && <Note tone="down">{error}</Note>}
        <Btn kind="primary" type="submit" write busy={busy} disabled={!ip.trim()}>{t("common.save")}</Btn>
      </form>
    </Sheet>
  );
}
