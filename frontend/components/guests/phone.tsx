"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Tile } from "@/components/device-row";
import { BarAction } from "@/components/devices/bar-action";
import { ExpiryForm, NewGuestForm } from "@/components/guests/guest-forms";
import { GuestNotices } from "@/components/guests/notices";
import { useGuests } from "@/components/guests/use-guests";
import { HoursTag } from "@/components/hours";
import { Btn, Status } from "@/components/kit/basics";
import { Sheet, useDialogs } from "@/components/kit/dialogs";
import { NavRow, PhonePage } from "@/components/kit/page";
import { Banner, EmptyState, Loaded } from "@/components/kit/states";
import { useCanEdit } from "@/lib/can-edit";
import { useFeatures } from "@/lib/features";
import { describeExpiry, expiresSoon, extendedExpiry } from "@/lib/guests";
import { useT } from "@/lib/i18n";
import { guestLook } from "@/lib/look";
import type { Guest } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

export function PhoneGuests({ startAdding = false }: { startAdding?: boolean }) {
  const t = useT();
  const format = useFormat();
  const router = useRouter();
  const canEdit = useCanEdit();
  const { actions } = useDialogs();
  const look = guestLook(useFeatures().features);
  const state = useGuests();
  const [adding, setAdding] = useState(startAdding);
  const [editing, setEditing] = useState<Guest | null>(null);
  const { guests, now } = state;

  function leaves(g: Guest): string {
    if (!g.effective_expires_at) return t("guests.neverText");
    if (Date.parse(g.effective_expires_at) <= now) return t("guests.expiredText");
    return t("guests.expiresText", { when: describeExpiry(g, now, t, format) });
  }

  async function menu(g: Guest) {
    if (!canEdit) return router.push(`/devices/${g.id}`);
    // A guest without an expiry has nothing to extend.
    const extend = g.effective_expires_at ? [{ value: "2", label: t("guests.extend2h") }, { value: "24", label: t("guests.extend1d") }] : [];
    const choice = await actions(g.name, [...extend, { value: "change", label: t("guests.change") }, { value: "open", label: t("guests.open") }, { value: "remove", label: t("guests.revoke"), danger: true }]);
    if (choice === "open") router.push(`/devices/${g.id}`);
    else if (choice === "change") setEditing(g);
    else if (choice === "remove") void state.remove(g);
    else if (choice) void state.setExpiry(g, extendedExpiry(g, Number(choice), Date.now()));
  }

  return (
    <PhonePage
      title={t("guests.title")}
      sub={t("guests.sub")}
      back={{ href: "/more", label: t("shell.more") }}
      actions={<BarAction write aria-haspopup="dialog" onClick={() => setAdding(true)}>{t("guests.addShort")}</BarAction>}
    >
      <GuestNotices state={state} />
      {state.data && state.error && <div className="banners"><Banner title={t("guests.loadError")}>{state.error}</Banner></div>}
      <section className="sec">
        <Loaded data={state.data} error={state.error} onRetry={() => void state.reload()}>
          {() => guests.length === 0 ? (
            <EmptyState icon="guests" title={t("guests.empty")} text={t("guests.emptyText")}><Btn kind="primary" write onClick={() => setAdding(true)}>{t("guests.add")}</Btn></EmptyState>
          ) : (
            <ul className="list">
              {guests.map((g) => (
                <li key={g.id}>
                  <button type="button" className="row" aria-haspopup="dialog" onClick={() => void menu(g)}>
                    <Tile look={look} state={g.online ? "ok" : "off"} />
                    <span className="row__b">
                      <span className="row__t">{g.name}</span>
                      <span className="row__m"><span className="num">{g.last_ip ?? "—"}</span> · {t(g.online ? "common.state.ok" : "common.state.off").toLowerCase()}</span>
                    </span>
                    <span className="trail" suppressHydrationWarning>
                      {expiresSoon(g, now) ? <Status state="wait">{leaves(g)}</Status> : <span className="row__v">{leaves(g)}</span>}
                      <HoursTag hours={g.hours} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Loaded>
        <p className="sec__f">{t("guests.foot")}{guests.some((g) => g.expiry_source === "inactive") && ` ${t("guests.idleNote")}`}</p>
      </section>
      <section className="sec"><ul className="list"><NavRow href="/groups?edit=guests" title={t("guests.rules")} meta={t("guests.rulesHint")} /></ul></section>
      {adding && <Sheet title={t("guests.new")} onClose={() => setAdding(false)}><div className="sheet__b"><NewGuestForm rules={state.rules} onDone={() => setAdding(false)} /></div></Sheet>}
      {editing && <Sheet title={t("guests.changeFor", { name: editing.name })} onClose={() => setEditing(null)}><div className="sheet__b"><ExpiryForm guest={editing} state={state} onDone={() => setEditing(null)} /></div></Sheet>}
    </PhonePage>
  );
}
