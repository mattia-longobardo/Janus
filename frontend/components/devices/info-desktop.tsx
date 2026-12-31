"use client";

import { AccessCard } from "@/components/devices/access-card";
import { riskLevel } from "@/components/devices/advice";
import { PresenceWeek, shareText, TodoText, usePresence, useScanText, useTodo } from "@/components/devices/info-parts";
import { useIdentity, useSecurity, type DeviceState, type Security } from "@/components/devices/use-device";
import { useLinks } from "@/components/devices/use-links";
import { Btn, Tag } from "@/components/kit/basics";
import { Card } from "@/components/kit/page";
import { useCanEdit } from "@/lib/can-edit";
import { useDevices } from "@/lib/devices";
import { useT } from "@/lib/i18n";
import { riskReason } from "@/lib/issues";
import type { Device, Group } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

export function DesktopInfo({ device, state }: { device: Device; state: DeviceState }) {
  const t = useT();
  const security = useSecurity(device);
  const todo = useTodo(device, security);
  const card = (todo.reasons.length > 0 || todo.tips.length > 0) && (
    <Card title={t("devices.todo")} className={todo.bad ? "todo" : undefined}><div className="card__b"><TodoText todo={todo} /></div></Card>
  );
  return (
    <div className="grid-2">
      <div className="col">
        {todo.bad && card}
        <NetworkCard device={device} />
        <AccessCard device={device} groups={state.groups} group={state.group} />
        {!todo.bad && card}
      </div>
      <div className="col">
        <SecurityCard device={device} group={state.group} security={security} />
        <IdentityCard device={device} />
        <PresenceCard device={device} />
      </div>
    </div>
  );
}

/** Where the map says it is connected; empty when the map does not know. */
export function useConnection(device: Device): string {
  return useLinks(useDevices().devices).connection(device.id);
}

function NetworkCard({ device }: { device: Device }) {
  const t = useT();
  const format = useFormat();
  const connection = useConnection(device);
  const wrong = device.issues.some((i) => i.kind === "ip_mismatch");
  return (
    <Card title={t("devices.network")}>
      <dl className="kv">
        <dt>{t("devices.ip")}</dt><dd className="num">{device.last_ip ?? "—"} {wrong && <Tag tone="down">{t("devices.wrongIp")}</Tag>}</dd>
        <dt>{t("devices.reservedIp")}</dt><dd className="num">{device.static_ip ?? <span className="muted">{t("devices.dynamicIp")}</span>}</dd>
        <dt>MAC</dt><dd className="num">{device.mac ?? "—"} {device.private_mac && <Tag tone="warn">{t("common.privateMac")}</Tag>}</dd>
        {connection && <><dt>{t("devices.connection")}</dt><dd>{connection}</dd></>}
        {device.dhcp_hostname && <><dt>{t("devices.dhcpName")}</dt><dd className="num">{device.dhcp_hostname}</dd></>}
        <dt>{t("devices.firstSeen")}</dt><dd className="num">{format.dateTime(device.first_seen)}</dd>
        <dt>{t("devices.lastSeen")}</dt><dd className="num" suppressHydrationWarning>{device.online ? t("devices.now") : format.dateTime(device.last_seen)}</dd>
      </dl>
    </Card>
  );
}

const RISK_TONE = { high: "down", warning: "warn", none: undefined } as const;
const LEVEL_TONE = { high: "down", medium: "warn", low: undefined, none: undefined } as const;

function SecurityCard({ device, group, security }: { device: Device; group: Group | undefined; security: Security }) {
  const t = useT();
  const { services, data, error } = security;
  const scan = useScanText(device, group, security.scanWindow);
  const level = riskLevel(services);
  return (
    <Card
      title={<>{t("devices.security")} {services.length > 0 && <Tag tone={LEVEL_TONE[level]}>{t(`devices.riskLevel.${level}`)}</Tag>}</>}
      action={<Btn size="sm" write disabled={!security.canScan} onClick={() => void security.scan()}>{t("devices.scan")}</Btn>}
    >
      {services.length === 0 ? <p className="card__b">{!data ? error ?? t("common.loading") : t(device.last_scan_at ? "devices.noPorts" : "devices.notScanned")}</p> : (
        <table className="dt dt--ports">
          <thead><tr><th scope="col">{t("devices.port")}</th><th scope="col">{t("devices.service")}</th><th scope="col">{t("devices.risk")}</th><th scope="col"><span className="vh">{t("devices.actions")}</span></th></tr></thead>
          <tbody>
            {services.map((s) => (
              <tr key={`${s.port}/${s.proto}`}>
                <td className="num">{s.port}/{s.proto}</td>
                <td>{s.service ?? t("common.unknown")}{s.version && <span className="muted"> · {s.version}</span>}{s.risk_reason && <span className="src"> · {riskReason(s.risk_reason, t)}</span>}</td>
                <td><Tag tone={s.muted ? undefined : RISK_TONE[s.risk]}>{t(s.muted ? "devices.risk.muted" : `devices.risk.${s.risk}`)}</Tag></td>
                <td className="ra"><MuteButton service={s} security={security} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="card__f" suppressHydrationWarning>{scan}</p>
    </Card>
  );
}

export function MuteButton({ service: s, security }: { service: Security["services"][number]; security: Security }) {
  const t = useT();
  const canEdit = useCanEdit();
  const port = `${s.port}/${s.proto}`;
  return (
    <button type="button" className="xb xb--link" disabled={!canEdit} aria-label={t(s.muted ? "devices.unmutePort" : "devices.mutePort", { port })} onClick={() => void security.mute(s)}>
      {t(s.muted ? "devices.unmute" : "devices.mute")}
    </button>
  );
}

function IdentityCard({ device }: { device: Device }) {
  const t = useT();
  const { facts, loaded, error } = useIdentity(device);
  return (
    <Card title={t("devices.identity")}>
      {facts.length === 0 ? <p className="card__b">{loaded ? t("devices.identityNone") : error ?? t("common.loading")}</p> : (
        <dl className="kv">{facts.map((f) => [<dt key={f.field}>{t(`devices.fact.${f.field}`)}</dt>, <dd key={`${f.field}v`}>{f.fact.value} <span className="src">· {f.source}</span></dd>])}</dl>
      )}
    </Card>
  );
}

function PresenceCard({ device }: { device: Device }) {
  const t = useT();
  const { data, days, error } = usePresence(device);
  return (
    <Card title={t("devices.presence7", { n: 7 })}>
      {!data ? <p className="card__b">{error ?? t("common.loading")}</p> : (
        <>
          <PresenceWeek days={days} />
          <div className="pres__x" aria-hidden="true">{["00", "06", "12", "18", "24"].map((h) => <span key={h}>{h}</span>)}</div>
          <p className="card__f">{shareText(days, t)}</p>
        </>
      )}
    </Card>
  );
}
