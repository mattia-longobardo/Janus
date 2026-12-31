"use client";

import Link from "next/link";

import type { Zone } from "@/components/board/model";
import { HoursTag, useHoursText } from "@/components/hours";
import { Btn, LinkBtn, Status } from "@/components/kit/basics";
import { presenceHours } from "@/components/overview/data";
import { BackButton } from "@/components/overview/group-view";
import { useCanEdit } from "@/lib/can-edit";
import { colorProps } from "@/lib/colors";
import { useDeviceActions } from "@/lib/device-actions";
import { deviceIp } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { issueSummary } from "@/lib/issues";
import { stateOf } from "@/lib/status";
import type { Device, Group, MapLink, Presence, ServiceItem } from "@/lib/types";
import { useFormat } from "@/lib/use-format";
import { useResource } from "@/lib/use-resource";

const HOURS = 24;

/** Panel of one device: what it is, whether it is safe, and the two changes one makes from here (block, group). */
export function Inspector({ device, zone, groups, devices, links, onBack, onChanged }: {
  device: Device; zone: Zone | undefined; groups: Group[]; devices: Device[]; links: MapLink[]; onBack: () => void; onChanged: () => void;
}) {
  const t = useT();
  const format = useFormat();
  const hoursText = useHoursText();
  const canEdit = useCanEdit();
  const { block, unblock, move } = useDeviceActions();
  const { data: services } = useResource<ServiceItem[]>(`/devices/${device.id}/services`);
  const { data: presence } = useResource<Presence>(`/devices/${device.id}/presence?hours=${HOURS}`, { refreshMs: 60_000 });
  const state = stateOf(device);
  const uplink = links.find((l) => l.target_id === device.id);
  const source = uplink && devices.find((d) => d.id === uplink.source_id);
  const open = services?.filter((s) => s.state === "open") ?? [];
  const risky = open.filter((s) => s.risk !== "none" && !s.muted);
  const done = (ok: boolean) => ok && onChanged();
  const guest = device.access === "guest";
  return (
    <>
      <div className="panel__h">
        <BackButton label={zone ? t("overview.backToGroup", { name: zone.name }) : t("overview.backToList")} onClick={onBack} />
        <div><h2 className="h2l">{device.name}</h2><p className="sub">{zone && <i className="gc" aria-hidden="true" {...colorProps(zone.look.color)} />}{zone?.name ?? t("common.infrastructure")}</p></div>
      </div>
      {device.issues.length > 0 && <p className="reason">{issueSummary(device, t)}</p>}
      <dl className="kv">
        <dt>{t("common.status")}</dt><dd><Status state={state}>{t(`common.state.${state}`)}</Status> <span className="muted" suppressHydrationWarning>· {device.online ? t("overview.now") : format.ago(device.last_seen)}</span></dd>
        <dt>{t("common.access")}</dt><dd>{t(`common.access.${device.access}`)} <HoursTag hours={device.hours} />{device.hours && <small className="kv__s">{hoursText(device.hours)}</small>}</dd>
        <dt>IP</dt><dd className="num">{deviceIp(device) ?? "—"} {device.static_ip && <span className="muted">{t("overview.reserved")}</span>}</dd>
        <dt>MAC</dt><dd className="num">{device.mac ?? "—"}</dd>
        <dt>{t("overview.vendor")}</dt><dd>{device.vendor ?? (device.private_mac ? t("common.privateMac") : t("common.unknown"))}</dd>
        {device.dhcp_hostname && <><dt>{t("overview.dhcpName")}</dt><dd className="num">{device.dhcp_hostname}</dd></>}
        {source && <><dt>{t("overview.link")}</dt><dd>{t(uplink.kind === "wifi" ? "overview.linkWifi" : "overview.linkWired", { name: source.name })}</dd></>}
        {device.first_seen && <><dt>{t("overview.firstSeen")}</dt><dd>{format.dateTime(device.first_seen)}</dd></>}
      </dl>
      <div className="panel__h"><h2>{t("overview.security")}</h2></div>
      {services && (
        <p className="risk" data-r={risky.some((s) => s.risk === "high") ? "high" : risky.length ? "warn" : "ok"}>
          {open.length ? t("overview.openPorts", { ports: open.map((s) => `${s.port}${s.service ? ` ${s.service}` : ""}`).join(", ") })
            : device.last_scan_at ? t("overview.noRisk", { ago: format.ago(device.last_scan_at) }) : t("overview.neverScanned")}
        </p>
      )}
      <div className="panel__h"><h2>{t("overview.last24")}</h2></div>
      {presence && <div className="hist"><PresenceStrip presence={presence} /></div>}
      {!guest && (
        <div className="move">
          <label htmlFor="inspector-group">{t("common.group")}</label>
          <select id="inspector-group" className="input" disabled={!canEdit} value={device.group_id ?? ""} onChange={async (e) => {
            const target = groups.find((g) => g.id === Number(e.target.value));
            if (target) done(await move([device], target));
          }}>
            {device.group_id === null && <option value="">{t("overview.chooseGroup")}</option>}
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
      )}
      <div className="acts">
        {device.access === "blocked"
          ? <Btn write kind="primary" onClick={async () => done(await unblock(device))}>{t("common.unblock")}</Btn>
          : guest ? <LinkBtn href="/guests">{t("overview.guestPage")}</LinkBtn>
          : <Btn write kind="danger" onClick={async () => done(await block([device]))}>{t("common.block")}</Btn>}
      </div>
      <div className="links">
        <Link href={`/devices/${device.id}/dns`}>{t("overview.dnsLink")}</Link>
        <Link href={`/devices/${device.id}?tab=events`}>{t("overview.eventsLink")}</Link>
        <Link href={`/devices/${device.id}`}>{t("overview.fullPage")}</Link>
      </div>
    </>
  );
}

function PresenceStrip({ presence }: { presence: Presence }) {
  const t = useT();
  const hours = presenceHours(presence, HOURS);
  const seen = hours.filter(Boolean).length;
  return (
    <>
      <div className="strip" role="img" aria-label={seen === HOURS ? t("overview.last24Always") : t("overview.last24Some", { n: seen })}>
        {hours.map((on, i) => <i key={i} data-s={on ? "ok" : "off"} />)}
      </div>
      <div className="strip__x" aria-hidden="true"><span>{t("overview.hours24ago")}</span><span>{t("overview.now")}</span></div>
    </>
  );
}
