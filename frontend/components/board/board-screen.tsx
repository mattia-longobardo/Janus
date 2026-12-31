"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Board } from "@/components/board/board";
import type { Zone } from "@/components/board/model";
import { useBoard } from "@/components/board/use-board";
import { DeviceRow } from "@/components/device-row";
import { Icon } from "@/components/icons";
import { Status } from "@/components/kit/basics";
import { colorProps } from "@/lib/colors";
import { Title, useT } from "@/lib/i18n";

/** Phone, full screen: the board to find one's way. Tap a group to fly to it; its devices open below as real rows. */
export function BoardScreen() {
  const t = useT();
  const params = useSearchParams();
  const { model, look } = useBoard();
  const [selected, setSelected] = useState(params.get("grp"));
  const chips = useRef<HTMLDivElement>(null);
  const zone = model.zones.find((z) => z.key === selected);
  const open = zone !== undefined;

  function select(key: string | null) {
    const was = selected;
    setSelected(key);
    const url = new URL(window.location.href);
    if (key) url.searchParams.set("grp", key);
    else url.searchParams.delete("grp");
    window.history.replaceState(null, "", url);
    if (!key && was) window.setTimeout(() => chips.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(was)}"]`)?.focus());
  }
  const inset = () => ({ l: 0, r: 0, t: 64, b: open ? window.innerHeight * 0.48 : 64 });

  return (
    <div className="mb">
      <Title>{t("overview.board")}</Title>
      <Board
        model={model} group={zone?.key} mode="groups" inset={inset} onGroup={select}
        fallback={
          <div className="stage"><div className="fb">
            {model.zones.map((z) => (
              <button key={z.key} type="button" className="row row--tile" onClick={() => select(z.key)}>
                <span className="gbar" {...colorProps(z.look.color)} />
                <span className="row__b"><span className="row__t">{z.name}</span><span className="row__m">{t("common.devices", { n: z.members.length })}</span></span>
              </button>
            ))}
          </div></div>
        }
      />
      <header className="cap cap--top lg"><Link className="ib ib--back" href="/map"><Icon name="back" /><span>{t("shell.mapShort")}</span></Link><h1>{t("overview.board")}</h1></header>
      <p className="leg lg"><Status state="ok">{t("overview.onlineWord")}</Status><Status state="off">{t("overview.offlineWord")}</Status><Status state="down">{t("overview.blockedWord", { n: 1 })}</Status></p>
      <main id="content" tabIndex={-1}>
        <div className="chips" ref={chips} role="group" aria-label={t("overview.groupsLabel")} hidden={open}>
          {model.zones.map((z) => (
            <button key={z.key} type="button" className="chip lg" data-key={z.key} aria-pressed={false} onClick={() => select(z.key)} {...colorProps(z.look.color)}>
              <span className="sw" aria-hidden="true" />{z.name} <span className="num">{z.members.length}</span>
            </button>
          ))}
        </div>
        {zone && <ZoneSheet key={zone.key} zone={zone} look={look} onClose={() => select(null)} />}
      </main>
    </div>
  );
}

function ZoneSheet({ zone, look, onClose }: { zone: Zone; look: ReturnType<typeof useBoard>["look"]; onClose: () => void }) {
  const t = useT();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <section className="mb-p lg" aria-labelledby="zone-title">
      <div className="sheet__h">
        <div><h2 id="zone-title" ref={title} tabIndex={-1}>{zone.name}</h2><p className="num">{t("overview.onlineOfLong", { on: zone.online, total: zone.members.length })}{zone.group && ` · ${zone.group.range_start} – ${zone.group.range_end}`}</p></div>
        <button type="button" className="ib" aria-label={t("common.close")} onClick={onClose}><Icon name="close" /></button>
      </div>
      {zone.members.length === 0 ? <p className="mb-p__e">{t("overview.emptyGroup")}</p> : <ul className="list">{zone.members.map((d) => <DeviceRow key={d.id} device={d} look={look(d)} />)}</ul>}
    </section>
  );
}
