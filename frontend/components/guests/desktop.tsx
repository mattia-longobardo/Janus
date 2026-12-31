"use client";

import Link from "next/link";
import { Fragment, useState } from "react";

import { ExpiryForm, NewGuestForm } from "@/components/guests/guest-forms";
import { GuestNotices } from "@/components/guests/notices";
import { useGuests } from "@/components/guests/use-guests";
import { HoursTag } from "@/components/hours";
import { Icon } from "@/components/icons";
import { Btn, LinkBtn, Status, Tag } from "@/components/kit/basics";
import { DesktopPage } from "@/components/kit/page";
import { Banner, EmptyState, Loaded } from "@/components/kit/states";
import { useCanEdit } from "@/lib/can-edit";
import { describeExpiry, expiresSoon } from "@/lib/guests";
import { useT } from "@/lib/i18n";
import type { Guest } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

export function DesktopGuests({ startAdding = false }: { startAdding?: boolean }) {
  const t = useT();
  const format = useFormat();
  const canEdit = useCanEdit();
  const state = useGuests();
  const [adding, setAdding] = useState(startAdding);
  const [editing, setEditing] = useState<string | null>(null);
  const { guests, now } = state;

  function expiry(g: Guest) {
    const text = describeExpiry(g, now, t, format);
    return (
      <span title={g.effective_expires_at ? format.dateTime(g.effective_expires_at) : undefined}>
        {expiresSoon(g, now) ? <Tag tone="warn">{text}</Tag> : text}
        {g.expiry_source === "global" && <span className="muted"> {t("guests.sourceGeneral")}</span>}
        {g.expiry_source === "inactive" && <span className="muted"> {t("guests.sourceIdle")}</span>}
      </span>
    );
  }

  return (
    <DesktopPage
      title={t("guests.title")}
      count={state.data && guests.length}
      description={t("guests.lead")}
      actions={<>
        <LinkBtn href="/groups?edit=guests">{t("guests.rules")}</LinkBtn>
        <Btn kind="primary" write aria-expanded={adding} onClick={() => setAdding(!adding)}>{t("guests.add")}</Btn>
      </>}
    >
      <GuestNotices state={state} />
      {adding && (
        <section className="card gap-b">
          <div className="card__h"><h2 className="card__t">{t("guests.new")}</h2></div>
          <NewGuestForm rules={state.rules} onDone={() => setAdding(false)} onCancel={() => setAdding(false)} />
        </section>
      )}
      {state.data && state.error && <div className="banners"><Banner title={t("guests.loadError")}>{state.error}</Banner></div>}
      <div className="tw">
        <Loaded data={state.data} error={state.error} onRetry={() => void state.reload()}>
          {() => guests.length === 0 ? <EmptyState icon="guests" title={t("guests.empty")} text={t("guests.emptyText")} /> : (
            <table className="dt">
              <caption className="vh">{t("guests.title")}</caption>
              <thead><tr>
                <th scope="col">{t("common.name")}</th><th scope="col">{t("common.status")}</th><th scope="col" className="hide-m">MAC</th>
                <th scope="col" className="ra hide-m">{t("guests.lastIp")}</th><th scope="col" className="hide-m">{t("guests.since")}</th><th scope="col">{t("guests.expires")}</th>
                <th scope="col"><span className="vh">{t("devices.actions")}</span></th>
              </tr></thead>
              <tbody>
                {guests.map((g) => (
                  <Fragment key={g.id}>
                    <tr className="r">
                      <td><Link className="nm" href={`/devices/${g.id}`}>{g.name}</Link></td>
                      <td><Status state={g.online ? "ok" : "off"}>{t(g.online ? "common.state.ok" : "common.state.off")}</Status> <HoursTag hours={g.hours} /></td>
                      <td className="hide-m num">{g.mac ?? "—"}</td>
                      <td className="ra hide-m num">{g.last_ip ?? "—"}</td>
                      <td className="hide-m num">{format.dateTime(g.guest_since)}</td>
                      <td suppressHydrationWarning>{expiry(g)}</td>
                      <td className="ra">
                        <Btn size="sm" write aria-label={t("guests.changeFor", { name: g.name })} aria-expanded={editing === g.id} onClick={() => setEditing(editing === g.id ? null : g.id)}>{t("guests.change")}</Btn>{" "}
                        <button type="button" className="act" aria-label={t("guests.removeNamed", { name: g.name })} disabled={!canEdit} onClick={() => void state.remove(g)}><Icon name="trash" /></button>
                      </td>
                    </tr>
                    {editing === g.id && <tr><td colSpan={7} className="edit-row"><ExpiryForm guest={g} state={state} onDone={() => setEditing(null)} onCancel={() => setEditing(null)} /></td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </Loaded>
      </div>
      {guests.some((g) => g.expiry_source === "inactive") && <p className="muted small">{t("guests.idleNote")}</p>}
    </DesktopPage>
  );
}
