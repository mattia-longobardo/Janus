"use client";

import clsx from "clsx";
import { useEffect, useRef, useState } from "react";

import { Tile } from "@/components/device-row";
import { BarAction } from "@/components/devices/bar-action";
import { Btn, LinkBtn } from "@/components/kit/basics";
import { KvRow, PhonePage, Section } from "@/components/kit/page";
import { EmptyState, Loaded, Note } from "@/components/kit/states";
import { Decision } from "@/components/pending/decision";
import { useApproval } from "@/components/pending/use-approval";
import { useAllGuests, useHashId, usePending, useQuarantine, useSyncNow, type Uplink } from "@/components/pending/use-pending";
import { useDeviceActions } from "@/lib/device-actions";
import { useT } from "@/lib/i18n";
import { deviceLook } from "@/lib/look";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

/** One request at a time, like a queue: evidence, then name, group and access, then Block / Approve under the thumb. */
export function PhonePending() {
  const t = useT();
  const { data, error, reload, devices, uplink } = usePending();
  const target = useHashId();
  const [current, setCurrent] = useState<string | null>(null);
  const [decided, setDecided] = useState(0);
  const at = Math.max(0, devices.findIndex((d) => d.id === (current ?? target)));
  const device = devices[at];

  function next(done: boolean) {
    setCurrent(devices[(at + 1) % devices.length]?.id ?? null);
    if (done) setDecided((n) => n + 1);
    window.scrollTo({ top: 0 });
    document.getElementById("content")?.focus({ preventScroll: true });
  }

  if (device) return <Request key={device.id} device={device} uplink={uplink(device)} devices={devices} at={at} decided={decided} onNext={next} />;
  return (
    <PhonePage title={t("pending.title")}>
      <Loaded data={data} error={error} onRetry={() => void reload()}>
        {() => <EmptyState icon="ok" title={t("pending.emptyTitle")} text={t("pending.emptyText")}><LinkBtn href="/">{t("pending.goHome")}</LinkBtn></EmptyState>}
      </Loaded>
    </PhonePage>
  );
}

function Request({ device, uplink, devices, at, decided, onNext }: {
  device: Device; uplink: Uplink | null; devices: Device[]; at: number; decided: number; onNext: (done: boolean) => void;
}) {
  const t = useT();
  const format = useFormat();
  const guests = useAllGuests();
  const sync = useSyncNow();
  const quarantine = useQuarantine();
  const { block } = useDeviceActions();
  const form = useApproval(device, () => onNext(true));
  const problem = useRef<HTMLDivElement>(null);
  useEffect(() => { if (form.problem && form.problem.field !== "ip") problem.current?.scrollIntoView({ block: "center" }); }, [form.problem]);

  const approveLabel = form.access === "guest" ? t("pending.approveGuest") : form.group ? t("pending.approveIn", { group: form.group.name }) : t("common.approve");
  return (
    <PhonePage
      title={t("pending.title")}
      back={{ href: "/", label: t("shell.overview") }}
      actions={guests.enabled && <BarAction write disabled={guests.busy} onClick={() => void guests.run(devices)}>{t("pending.allGuestsShort")}</BarAction>}
      act={<>
        <Btn kind="danger" write disabled={form.busy} onClick={() => void block([device]).then((done) => done && onNext(true))}>{t("common.block")}</Btn>
        <Btn kind="primary" write busy={form.busy} className="b--fit" onClick={() => void form.approve()}><span className="clip">{approveLabel}</span></Btn>
      </>}
    >
      <p className="m-sub m-sub--act" aria-live="polite">
        <span suppressHydrationWarning>{t("pending.position", { i: at + 1, n: devices.length, ago: format.ago(device.first_seen) })}</span>
        {devices.length > 1 && <button type="button" className="xb xb--link" onClick={() => onNext(false)}>{t("pending.skip")}</button>}
      </p>
      <div className="deck__p" aria-hidden="true">
        {Array.from({ length: decided }, (_, i) => <i key={`d${i}`} className="is-done" />)}
        {devices.map((d, i) => <i key={d.id} className={clsx(i === at && "is-on")} />)}
      </div>
      <section className="sec">
        <div className="card card--wait">
          <div className="card__h">
            <Tile look={deviceLook(device, form.groups)} state="wait" />
            <div>
              <h2 className="card__t">{device.name || t("common.unnamed")}</h2>
              <p className="card__m">{device.private_mac ? t("common.privateMac") : device.vendor ?? t("pending.vendorUnknown")}</p>
            </div>
          </div>
        </div>
      </section>
      <Section title={t("pending.known")} foot={device.private_mac ? t("pending.privateHint") : undefined}>
        <ul className="list">
          {uplink && <KvRow label={t("pending.uplink")}>{uplink.name}</KvRow>}
          {uplink?.signal != null && <KvRow label={t("pending.signalLabel")}>{t("pending.signal", { dbm: uplink.signal })}</KvRow>}
          <KvRow label={t("pending.currentIp")}><span className="num">{device.last_ip ?? "—"}</span>{quarantine.inside(device.last_ip) && ` · ${t("common.quarantine")}`}</KvRow>
          <KvRow label="MAC"><span className="num">{device.mac ?? "—"}</span></KvRow>
          <KvRow label={t("pending.dhcpName")}><span className="num">{device.dhcp_hostname ?? t("pending.notSent")}</span></KvRow>
          <KvRow label={t("pending.firstSeen")}><span className="num">{format.dateTime(device.first_seen)}</span></KvRow>
          <KvRow label={t("pending.lastSeen")}><span className="num">{device.online ? t("common.ago.now") : format.dateTime(device.last_seen)}</span></KvRow>
        </ul>
      </Section>
      <Section title={t("pending.ifApproved")}>
        <Decision form={form} />
        <div ref={problem}>{form.problem?.field === "form" && <div className="pad"><Note tone="down">{form.problem.text}</Note></div>}</div>
      </Section>
      {sync.available && (
        <section className="sec pad-x"><Btn write busy={sync.busy} className="wide" onClick={() => void sync.run()}>{t(sync.dry ? "pending.syncPreview" : "pending.sync")}</Btn></section>
      )}
    </PhonePage>
  );
}
