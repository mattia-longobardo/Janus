"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

import { GroupBadge } from "@/components/device-row";
import { badRange, groupChanges, groupDraft, type GroupDraft } from "@/components/groups/draft";
import { GroupNotes } from "@/components/groups/desktop";
import { LookFields } from "@/components/groups/look";
import { PhoneGroup, PhoneGuests } from "@/components/groups/phone-detail";
import { focusFirst } from "@/components/groups/phone-sheets";
import { RangeFields } from "@/components/groups/rule-field";
import type { GroupsData } from "@/components/groups/use-groups-page";
import { HoursTag } from "@/components/hours";
import { Icon } from "@/components/icons";
import { Btn, TextField } from "@/components/kit/basics";
import { Sheet, useDialogs } from "@/components/kit/dialogs";
import { PhonePage, Section } from "@/components/kit/page";
import { EmptyState, ErrorState, Note, Skeleton } from "@/components/kit/states";
import { api, errorText } from "@/lib/api";
import { useCanEdit } from "@/lib/can-edit";
import { useI18n, useT } from "@/lib/i18n";
import { rangeLabel } from "@/lib/ipplan";
import { groupLook, type Look } from "@/lib/look";
import { useShell } from "@/lib/shell-context";
import type { Group, Hours } from "@/lib/types";
import Link from "next/link";

/** Phone: the list, then `?edit=<id>|guests` for one of them, whose hours have their own screen (`&v=hours`). */
export function GroupsPhone({ data }: { data: GroupsData }) {
  const params = useSearchParams();
  const edit = params.get("edit") ?? params.get("id");
  const hours = params.get("v") === "hours";
  const group = data.groups.find((g) => String(g.id) === edit);
  if (group) return <PhoneGroup key={edit} group={group} data={data} hours={hours} />;
  if (edit === "guests" && data.guests) return <PhoneGuests data={data} guests={data.guests} hours={hours} />;
  return <GroupList data={data} creating={edit === "new"} />;
}

function Row({ href, look, name, count, range, sub, hours }: { href: string; look: Look | null; name: string; count: number | undefined; range: string | null; sub: string; hours?: Hours | null }) {
  const { t, rich } = useI18n();
  return (
    <li>
      <Link className="row grow" href={href}>
        {look ? <GroupBadge look={look} /> : <span className="gi" data-g="wait" aria-hidden="true"><Icon name="clock" /></span>}
        <span className="row__b">
          <span className="row__t">{name}</span>
          <span className="row__m">{count !== undefined && rich("common.devices", { n: <span className="num">{count}</span> }, count)} · {range ? <span className="num">{range}</span> : t("groups.noPool")}</span>
          <span className="row__m">{sub}</span>
        </span>
        <HoursTag hours={hours} of="group" />
        <Icon name="chevron" className="chev" />
      </Link>
    </li>
  );
}

function GroupList({ data, creating }: { data: GroupsData; creating: boolean }) {
  const t = useT();
  const router = useRouter();
  const canEdit = useCanEdit();
  const pending = useShell().counts?.pending;
  const { groups, guests, quarantine } = data;
  return (
    <PhonePage
      title={t("groups.title")} back={{ href: "/more", label: t("shell.more") }} sub={t("groups.leadShort")}
      actions={canEdit && <button type="button" className="ib" aria-haspopup="dialog" onClick={() => router.push("/groups?edit=new", { scroll: false })}>{t("groups.newShort")}</button>}
    >
      <GroupNotes data={data} className="gnotes" />
      <Section>
        {data.loaded ? groups.length ? (
          <ul className="list">
            {groups.map((g) => (
              <Row key={g.id} href={`/groups?edit=${g.id}`} look={groupLook(g)} name={g.name} count={g.device_count} range={rangeLabel(g.range_start, g.range_end)} sub={t(`common.access.${g.default_access}`)} hours={g.hours} />
            ))}
          </ul>
        ) : <EmptyState icon="groups" title={t("groups.emptyTitle")} text={t("groups.emptyText")} />
          : data.error ? <ErrorState title={t("groups.loadErrorTitle")} text={data.error} onRetry={data.reload} /> : <Skeleton rows={6} />}
      </Section>
      {data.loaded && (guests || quarantine) && (
        <Section title={t("groups.special")}>
          <ul className="list">
            {guests && <Row href="/groups?edit=guests" look={guests.look} name={t("common.guests")} count={guests.list.length} range={guests.pool && rangeLabel(guests.pool.start, guests.pool.end)} sub={t("common.access.guest")} hours={guests.settings?.hours} />}
            {quarantine && <Row href="/settings#network" look={null} name={t("common.quarantine")} count={pending} range={rangeLabel(quarantine.start, quarantine.end)} sub={t("groups.wholeNetwork")} />}
          </ul>
        </Section>
      )}
      {creating && canEdit && <NewGroupSheet data={data} onClose={() => router.replace("/groups", { scroll: false })} />}
    </PhonePage>
  );
}

function NewGroupSheet({ data, onClose }: { data: GroupsData; onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useDialogs();
  const [draft, setDraft] = useState<GroupDraft>(() => groupDraft());
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wrong = badRange(draft.range_start, draft.range_end);
  const span = wrong ? null : data.usage(draft.range_start, draft.range_end);
  const set = (patch: Partial<GroupDraft>) => { setDraft({ ...draft, ...patch }); setError(null); };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (wrong || !draft.name.trim()) return;
    setBusy(true);
    try {
      const group = await api.post<Group>("/groups", groupChanges(draft));
      toast(t("groups.created", { name: group.name }));
      router.replace(`/groups?edit=${group.id}`);
    } catch (err) {
      setError(errorText(err, t));
      setBusy(false);
    }
  }
  return (
    <Sheet title={t("groups.new")} onClose={onClose}>
      <form ref={focusFirst} className="sheet__b sform" onSubmit={onSubmit} noValidate>
        <TextField label={t("groups.name")} value={draft.name} required maxLength={64} autoComplete="off" placeholder={t("groups.namePlaceholder")} onChange={(e) => set({ name: e.target.value })} aria-invalid={tried && !draft.name.trim() ? true : undefined} />
        <LookFields color={draft.color} icon={draft.icon} onColor={(color) => set({ color })} onIcon={(icon) => set({ icon })} />
        <RangeFields start={draft.range_start} end={draft.range_end} onStart={(range_start) => set({ range_start })} onEnd={(range_end) => set({ range_end })} endError={tried && wrong ? t("groups.badRange") : undefined} />
        <Note>{span && `${t("groups.rangeSize", { n: span.total, free: span.total - span.used })}. `}{t("groups.later")}</Note>
        {error && <Note tone="down">{error}</Note>}
        <Btn kind="primary" type="submit" write busy={busy}>{t("groups.create")}</Btn>
      </form>
    </Sheet>
  );
}
