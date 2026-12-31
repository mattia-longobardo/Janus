"use client";

import Link from "next/link";
import { useState } from "react";

import { DeviceTrail, Tile } from "@/components/device-row";
import { BarAction } from "@/components/devices/bar-action";
import { IssueTag, ScannerBanner } from "@/components/devices/parts";
import { sectionsOf } from "@/components/devices/sort";
import { SwipeRow } from "@/components/devices/swipe-row";
import { useSectionName } from "@/components/devices/table";
import { applyFilter, STATES } from "@/components/devices/use-filter";
import { useDeviceList, type DeviceList } from "@/components/devices/use-list";
import { useGroupPick } from "@/components/devices/use-group-pick";
import { Icon } from "@/components/icons";
import { Btn, LinkBtn, SearchBox, useBtnClass } from "@/components/kit/basics";
import { PhonePage } from "@/components/kit/page";
import { Banner, EmptyState, Loaded } from "@/components/kit/states";
import { colorProps } from "@/lib/colors";
import { deviceIp } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { stateOf } from "@/lib/status";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

export function PhoneDevices() {
  const t = useT();
  const list = useDeviceList();
  const pickGroup = useGroupPick();
  const section = useSectionName();
  const [picking, setPicking] = useState(false);
  const { data, devices, shown, filter, set, error, reload, selected, actions, blockable } = list;
  const quiet = useBtnClass("quiet");
  const leave = () => { setPicking(false); list.select([]); };

  async function moveSelected() {
    const title = selected.length === 1 ? t("devices.moveNamed", { name: selected[0].name }) : t("devices.moveMany", { n: selected.length });
    const group = await pickGroup(title, list.groups);
    if (group && (await actions.move(selected, group))) leave();
  }

  return (
    <PhonePage
      title={t("devices.title")}
      sub={data && t("devices.onNetwork", { n: devices.length })}
      actions={devices.length > 0 && <BarAction write={!picking} onClick={() => (picking ? leave() : setPicking(true))}>{t(picking ? "common.done" : "common.select")}</BarAction>}
      act={picking && <>
        <p className="m-act__info" aria-live="polite">{selected.length ? t("devices.selected", { n: selected.length }) : t("devices.noneSelected")}</p>
        <Btn write disabled={!list.canMove} onClick={() => void moveSelected()}>{t("common.move")}</Btn>
        <Btn kind="danger" write disabled={!blockable.length} onClick={() => void actions.block(blockable).then((done) => done && leave())}>{t("common.block")}</Btn>
        <Btn kind="danger" write disabled={!selected.length} onClick={() => void actions.remove(selected).then((done) => done && leave())}>{t("common.delete")}</Btn>
      </>}
    >
      <ScannerBanner />
      {data && error && <Banner title={t("devices.loadError")} action={<Btn onClick={() => void reload()}>{t("common.retry")}</Btn>}>{error}</Banner>}
      <SearchBox value={filter.q} onChange={(q) => set({ q })} label={t("devices.searchLabel")} placeholder={t("devices.searchHint")} />
      <Chips list={list} />
      <p className="sec__f cnt" aria-live="polite">{data && shown.length !== devices.length ? t("devices.countOf", { shown: shown.length, total: devices.length }) : ""}</p>
      <Loaded data={data} error={error} onRetry={() => void reload()} rows={7}>
        {() => shown.length === 0 ? (
          devices.length === 0
            ? <EmptyState icon="devices" title={t("devices.empty")} text={t("devices.emptyText")}><LinkBtn href="/settings#network">{t("devices.checkNetwork")}</LinkBtn></EmptyState>
            : <EmptyState icon="search" title={t("devices.noMatch")} text={t("devices.noMatchText")}><Btn onClick={list.clear}>{t("devices.clearFilters")}</Btn></EmptyState>
        ) : (
          <div className={picking ? "selecting" : undefined}>
            {sectionsOf(shown, list.groups).map((s) => (
              <section key={s.id}>
                <h2 className="gh" {...colorProps(s.group?.color)}><span className="sw" aria-hidden="true" />{section(s)} <span className="num">{s.devices.length}</span></h2>
                <ul className="list">{s.devices.map((d) => <Row key={d.id} device={d} list={list} picking={picking} />)}</ul>
              </section>
            ))}
            {!picking && <div className="pad-x xls"><a className={`${quiet} wide`} href={list.exportHref} download><Icon name="download" />{t("devices.excel")}</a></div>}
          </div>
        )}
      </Loaded>
    </PhonePage>
  );
}

function Chips({ list: { devices, filter, set, groups } }: { list: DeviceList }) {
  const t = useT();
  const count = (s: (typeof STATES)[number] | "all") => applyFilter(devices, { q: "", s, a: "all", g: "all", flat: false }).length;
  const order = ["all", "issues", "online", "offline", "blocked", "out"] as const;
  return (
    <div className="chips" role="group" aria-label={t("devices.filter")}>
      {order.map((s) => (
        <button key={s} type="button" className="chip" aria-pressed={filter.s === s} onClick={() => set({ s })}>
          {s === "all" ? t("common.all") : t(s === "issues" ? "devices.filter.issuesShort" : `devices.filter.${s}`)} <span className="num">{count(s)}</span>
        </button>
      ))}
      {groups.map((g) => (
        <button key={g.id} type="button" className="chip" aria-pressed={filter.g === g.id} onClick={() => set({ g: filter.g === g.id ? "all" : g.id })} {...colorProps(g.color)}>
          <span className="sw" aria-hidden="true" />{g.name}
        </button>
      ))}
    </div>
  );
}

function Row({ device: d, list, picking }: { device: Device; list: DeviceList; picking: boolean }) {
  const t = useT();
  const format = useFormat();
  const pickGroup = useGroupPick();
  const state = stateOf(d);
  const name = d.name || t("common.unnamed");
  const inner = (
    <>
      <span className="cb" aria-hidden="true" />
      <Tile look={list.look(d)} state={state} />
      <span className="row__b">
        <span className="row__t">{name}</span>
        <span className="row__m" suppressHydrationWarning><span className="num">{deviceIp(d) ?? "—"}</span> · {d.online ? t("common.state.ok").toLowerCase() : format.ago(d.last_seen)}</span>
      </span>
      {d.health !== "ok" && state === "ok" ? <IssueTag device={d} /> : <DeviceTrail device={d} />}
    </>
  );
  if (picking) {
    const checked = list.selected.includes(d);
    return <li><button type="button" className="row" role="checkbox" aria-checked={checked} onClick={() => list.toggle(d.id)}>{inner}</button></li>;
  }
  const move = async () => {
    const group = await pickGroup(t("devices.moveNamed", { name }), list.groups, d.group_id);
    if (group) void list.actions.move([d], group);
  };
  const actions = [
    ...(d.access === "pending" ? [] : [{ label: t("common.move"), kind: "move" as const, run: () => void move() }]),
    ...(d.access !== "blocked" ? [{ label: t("common.block"), kind: "block" as const, run: () => void list.actions.block([d]) }]
      : d.group_id !== null ? [{ label: t("common.unblock"), kind: "block" as const, run: () => void list.actions.unblock(d) }] : []),
  ];
  return (
    <SwipeRow actions={actions}>
      <Link className="row" href={d.access === "pending" ? `/pending#${d.id}` : `/devices/${d.id}`} draggable={false}>{inner}<Icon name="chevron" className="chev" /></Link>
    </SwipeRow>
  );
}
