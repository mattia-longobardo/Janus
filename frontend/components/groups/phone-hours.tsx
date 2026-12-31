"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { HoursTag } from "@/components/hours";
import { HoursEditor } from "@/components/hours-editor";
import { Btn, LinkBtn } from "@/components/kit/basics";
import { useDialogs } from "@/components/kit/dialogs";
import { PhonePage } from "@/components/kit/page";
import { Note } from "@/components/kit/states";
import { useT } from "@/lib/i18n";
import { isValid, sameSchedule } from "@/lib/schedule";
import type { Hours, Schedule } from "@/lib/types";

/** Phone: the access hours on their own screen, because a schedule has many fields and needs Save. */
export function PhoneHours({ of, name, back, saved, hours, color, onSave }: {
  of: "groups" | "guests"; name: string; back: string; saved: Schedule | undefined; hours: Hours | null | undefined; color: string;
  /** Resolves to the reason when it was not saved. */
  onSave: (schedule: Schedule) => Promise<string | null>;
}) {
  const t = useT();
  const router = useRouter();
  const { toast } = useDialogs();
  const form = useRef<HTMLDivElement>(null);
  const [edit, setEdit] = useState<{ value: Schedule } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const value = edit ? edit.value : saved ?? null;

  async function save() {
    if (!isValid(value)) {
      setError(t("hours.fix"));
      form.current?.querySelector(".err")?.closest(".slot")?.querySelector<HTMLElement>("button")?.focus();
      return;
    }
    setBusy(true);
    const failed = await onSave(value);
    setBusy(false);
    if (failed) return setError(failed);
    toast(t("groups.hoursSaved"));
    router.push(back);
  }

  return (
    <PhonePage
      title={t("hours.title")} back={{ href: back, label: name }} sub={name}
      act={<><LinkBtn href={back}>{t("common.cancel")}</LinkBtn><Btn kind="primary" write busy={busy} disabled={sameSchedule(value, saved ?? null)} onClick={() => void save()}>{t("common.save")}</Btn></>}
    >
      <div className="hpage" ref={form}>
        {hours && hours.state !== "on" && <p><HoursTag hours={hours} of="group" /></p>}
        {error && <Note tone="down">{error}</Note>}
        <HoursEditor of={of} value={value} saved={saved} color={color} onChange={(next) => { setEdit({ value: next }); setError(null); }} />
      </div>
    </PhonePage>
  );
}
