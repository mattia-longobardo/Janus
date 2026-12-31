"use client";

import type { Zone } from "@/components/board/model";
import { HoursTag } from "@/components/hours";
import { GroupGlyph, Icon } from "@/components/icons";
import { LinkBtn, Status } from "@/components/kit/basics";
import { rangeSize } from "@/components/overview/feed";
import { colorProps } from "@/lib/colors";
import { deviceIp } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { stateOf } from "@/lib/status";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

export function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="btn btn--ghost btn--icon back" aria-label={label} onClick={onClick}><Icon name="back" /></button>;
}

/** Panel of one group (or the guests): its rules and devices. */
export function GroupView({ zone, onBack, onDevice }: { zone: Zone; onBack: () => void; onDevice: (device: Device) => void }) {
  const t = useT();
  const format = useFormat();
  const { group, members } = zone;
  const slots = group?.access_hours?.length ?? 0;
  return (
    <>
      <div className="panel__h">
        <BackButton label={t("overview.backToList")} onClick={onBack} />
        <div><h2 className="h2l"><i className="gc" aria-hidden="true" {...colorProps(zone.look.color)} />{zone.name}</h2>{group && <p className="sub num">{group.range_start} – {group.range_end}</p>}</div>
        <span className="sp" />
        <LinkBtn size="sm" href={`/groups?edit=${group?.id ?? "guests"}`}>{t("common.edit")}</LinkBtn>
      </div>
      <dl className="kv kv--3">
        <div><dt>{t("overview.online")}</dt><dd className="num">{t("overview.onlineOf", { on: zone.online, total: members.length })}</dd></div>
        {group && <div><dt>{t("overview.addresses")}</dt><dd className="num">{t("overview.onlineOf", { on: members.length, total: rangeSize(group) })}</dd></div>}
        <div><dt>{t(group ? "overview.newAccess" : "common.access")}</dt><dd>{t(`common.access.${group?.default_access ?? "guest"}`)}</dd></div>
      </dl>
      <dl className="kv kv--rules">
        {group && <><dt>{t("overview.scan")}</dt><dd>{group.scan_enabled ? t("overview.everyH", { n: group.scan_interval_hours }) : t("overview.scanOff")}</dd></>}
        {group && <><dt>{t("overview.offlineAlert")}</dt><dd>{group.offline_alert_hours ? t("overview.afterH", { n: group.offline_alert_hours }) : t("overview.alertOff")}</dd></>}
        {(group || zone.hours) && <><dt>{t("hours.title")}</dt><dd>{group && (slots ? t("overview.hoursSome", { n: slots }) : t("overview.hoursAlways"))} <HoursTag hours={zone.hours} of="group" /></dd></>}
      </dl>
      {members.length === 0 ? <p className="panel__e">{t("overview.emptyGroup")}</p> : (
        <table className="gt gt--dev">
          <thead><tr><th>{t("overview.device")}</th><th>{t("common.status")}</th><th className="r">IP</th><th className="r">{t("overview.last")}</th></tr></thead>
          <tbody>
            {members.map((d) => {
              const state = stateOf(d);
              return (
                <tr key={d.id}>
                  <td><button type="button" className="row" onClick={() => onDevice(d)}><GroupGlyph name={zone.look.icon} /><span>{d.name}</span></button></td>
                  <td><Status state={state}>{t(`common.state.${state}`)}</Status></td>
                  <td className="r num">{deviceIp(d)?.replace(/^.*\./, ".") ?? "—"}</td>
                  <td className="r" suppressHydrationWarning>{d.online ? t("overview.now") : format.ago(d.last_seen)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <div className="acts">
        {group
          ? <><LinkBtn href={`/ip-plan?g=${group.id}`}>{t("overview.inIpPlan")}</LinkBtn><LinkBtn href={`/devices?g=${group.id}`}>{t("overview.inDevices")}</LinkBtn></>
          : <LinkBtn href="/guests">{t("overview.guestPage")}</LinkBtn>}
      </div>
    </>
  );
}
