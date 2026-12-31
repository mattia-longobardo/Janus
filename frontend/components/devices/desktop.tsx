"use client";

import clsx from "clsx";
import { useState } from "react";

import { ScannerBanner } from "@/components/devices/parts";
import { DeviceTable } from "@/components/devices/table";
import { ACCESSES, STATES, type ListFilter } from "@/components/devices/use-filter";
import { useDeviceList, type DeviceList } from "@/components/devices/use-list";
import { Icon } from "@/components/icons";
import { Btn, LinkBtn, SearchBox, useBtnClass } from "@/components/kit/basics";
import { DesktopPage } from "@/components/kit/page";
import { Banner, EmptyState, Loaded } from "@/components/kit/states";
import { useCanEdit } from "@/lib/can-edit";
import { useT } from "@/lib/i18n";
import type { Access } from "@/lib/types";
import type { StateFilter } from "@/lib/filter";

export function DesktopDevices() {
  const t = useT();
  const list = useDeviceList();
  const { data, devices, shown, error, reload } = list;
  const quiet = useBtnClass("quiet");
  return (
    <DesktopPage
      title={t("devices.title")}
      count={data && devices.length}
      actions={<a className={quiet} href={list.exportHref} download><Icon name="download" />{t("devices.excel")}</a>}
    >
      <ScannerBanner />
      {data && error && <div className="banners"><Banner title={t("devices.loadError")} action={<Btn onClick={() => void reload()}>{t("common.retry")}</Btn>}>{error}</Banner></div>}
      <Filters list={list} />
      {list.selected.length > 0 && <Bulk list={list} />}
      <Loaded data={data} error={error} onRetry={() => void reload()} rows={8}>
        {() => shown.length > 0 ? <DeviceTable list={list} />
          : devices.length === 0 ? <div className="tw"><EmptyState icon="devices" title={t("devices.empty")} text={t("devices.emptyText")}><LinkBtn href="/settings#network">{t("devices.checkNetwork")}</LinkBtn></EmptyState></div>
          : <div className="tw"><EmptyState icon="search" title={t("devices.noMatch")} text={t("devices.noMatchText")}><Btn onClick={list.clear}>{t("devices.clearFilters")}</Btn></EmptyState></div>}
      </Loaded>
    </DesktopPage>
  );
}

function Filters({ list: { filter, set, groups, shown, devices, data } }: { list: DeviceList }) {
  const t = useT();
  return (
    <div className="bar" role="search">
      <SearchBox value={filter.q} onChange={(q) => set({ q })} label={t("devices.searchLabel")} placeholder={t("devices.searchHint")} />
      <select className="input" aria-label={t("common.status")} value={filter.s} onChange={(e) => set({ s: e.target.value as StateFilter })}>
        <option value="all">{t("devices.anyState")}</option>
        {STATES.map((s) => <option key={s} value={s}>{t(`devices.filter.${s}`)}</option>)}
      </select>
      <select className="input" aria-label={t("common.access")} value={filter.a} onChange={(e) => set({ a: e.target.value as Access | "all" })}>
        <option value="all">{t("devices.anyAccess")}</option>
        {ACCESSES.map((a) => <option key={a} value={a}>{t(`common.access.${a}`)}</option>)}
      </select>
      <select className="input" aria-label={t("common.group")} value={filter.g} onChange={(e) => set({ g: groupValue(e.target.value) })}>
        <option value="all">{t("devices.anyGroup")}</option>
        {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        <option value="none">{t("devices.noGroup")}</option>
      </select>
      <label className="chk"><input type="checkbox" checked={!filter.flat} onChange={(e) => set({ flat: !e.target.checked })} />{t("devices.byGroup")}</label>
      <span className="count num" aria-live="polite">{data && t("devices.countOf", { shown: shown.length, total: devices.length })}</span>
    </div>
  );
}

const groupValue = (value: string): ListFilter["g"] => (value === "all" || value === "none" ? value : Number(value));

function Bulk({ list }: { list: DeviceList }) {
  const t = useT();
  const canEdit = useCanEdit();
  const [groupId, setGroupId] = useState<number | null>(null);
  const { selected, groups, actions, blockable, then } = list;
  const group = groups.find((g) => g.id === groupId) ?? groups[0];
  return (
    <div className={clsx("bulk", "is-on")} role="region" aria-label={t("devices.selectedActions")}>
      <span aria-live="polite">{t("devices.selected", { n: selected.length })}</span>
      <span className="sp" />
      {group && <>
        <select className="input" aria-label={t("devices.moveTo")} value={group.id} disabled={!canEdit} onChange={(e) => setGroupId(Number(e.target.value))}>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <Btn write disabled={!list.canMove} onClick={() => void then(actions.move(selected, group))}>{t("common.move")}</Btn>
      </>}
      <Btn write disabled={!blockable.length} onClick={() => void then(actions.block(blockable))}>{t("common.block")}</Btn>
      <Btn write onClick={() => void then(actions.remove(selected))}>{t("common.delete")}</Btn>
      <Btn onClick={() => list.select([])}>{t("common.cancel")}</Btn>
    </div>
  );
}
