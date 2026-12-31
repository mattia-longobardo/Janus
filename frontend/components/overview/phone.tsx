"use client";

import Link from "next/link";

import { Board } from "@/components/board/board";
import type { BoardModel, Zone } from "@/components/board/model";
import type { useBoard } from "@/components/board/use-board";
import { HoursTag } from "@/components/hours";
import { Icon } from "@/components/icons";
import { DeviceRow } from "@/components/device-row";
import { Status } from "@/components/kit/basics";
import { KvRow, NavRow, PhonePage, Section } from "@/components/kit/page";
import { Banner, ErrorState, Skeleton } from "@/components/kit/states";
import { countStates, toHandle, useToday } from "@/components/overview/data";
import { RequestCard } from "@/components/overview/requests";
import { colorProps } from "@/lib/colors";
import { describeEvent, eventState } from "@/lib/events";
import { useFeatures } from "@/lib/features";
import { useI18n, useT } from "@/lib/i18n";
import { issueSummary } from "@/lib/issues";
import { providerPill } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import { useShell } from "@/lib/shell-context";
import type { Device, MaintenanceWindow } from "@/lib/types";
import { useFormat } from "@/lib/use-format";
import { nextScanIn, useNow } from "@/lib/use-now";
import { useResource } from "@/lib/use-resource";

const SHOWN = 3;

/** Overview on a phone: one sentence, then what to decide, the network, today and Janus itself. */
export function PhoneOverview({ data, quarantined }: { data: ReturnType<typeof useBoard>; quarantined: boolean }) {
  const t = useT();
  const { openSearch } = useShell();
  const { devices, guests, model, look, groups } = data;
  const { pending, problems } = toHandle(devices);
  const first = pending[0];
  return (
    <PhonePage title={t("shell.overview")} actions={<button type="button" className="ib" aria-label={t("common.search")} onClick={openSearch}><Icon name="search" /></button>}>
      {data.loaded && data.error && <Banner title={t("common.loadError")}>{data.error}</Banner>}
      {!data.loaded ? (data.error ? <ErrorState title={t("common.loadError")} text={data.error} onRetry={data.reload} /> : <Skeleton />) : (
        <>
          <Headline devices={[...devices, ...guests]} problems={problems.length} requests={pending.length} />
          {pending.length + problems.length > 0 && (
            <Section title={t("overview.toDecide")}>
              {first && <RequestCard key={first.id} device={first} groups={groups} quarantined={quarantined} onDone={data.reload} />}
              {(pending.length > 1 || problems.length > 0) && (
                <ul className="list list--gap">
                  {pending.length > 1 && <NavRow href="/pending" title={t("overview.morePending", { n: pending.length - 1 })} meta={pending.slice(1, 4).map((d) => d.name || t("common.unnamed")).join(", ")} />}
                  {problems.slice(0, SHOWN).map((d) => <DeviceRow key={d.id} device={d} look={look(d)} meta={issueSummary(d, t)} />)}
                  {problems.length > SHOWN && <NavRow href="/devices?s=issues" title={t("overview.moreProblems", { n: problems.length - SHOWN })} />}
                </ul>
              )}
            </Section>
          )}
          <Section title={t("overview.network")} action={<Link href="/map">{t("shell.mapShort")}</Link>}>
            {model.zones.length > 0 && <Preview model={model} />}
            <ul className="list list--gap">{model.zones.map((z) => <ZoneRow key={z.key} zone={z} />)}</ul>
          </Section>
          <Today />
          <SystemList />
        </>
      )}
    </PhonePage>
  );
}

function Headline({ devices, problems, requests }: { devices: Device[]; problems: number; requests: number }) {
  const t = useT();
  const { rich } = useI18n();
  const n = countStates(devices);
  const bad = problems > 0 && <em>{t("overview.headProblems", { n: problems })}</em>;
  const ask = requests > 0 && <b>{t("overview.headRequests", { n: requests })}</b>;
  return (
    <section className="hl" aria-label={t("overview.status")}>
      <p className="hl__t">{bad && ask ? rich("overview.headBoth", { problems: bad, requests: ask }) : bad || ask ? rich("overview.headOne", { what: bad || ask }) : t("overview.allGood")}</p>
      <p className="hl__m num">{t("overview.onlineOfLong", { on: n.ok, total: devices.length - n.wait })} · {t("overview.offlineN", { n: n.off })}</p>
    </section>
  );
}

function Preview({ model }: { model: BoardModel }) {
  const t = useT();
  return (
    <Link className="prev" href="/map?view=board" aria-label={`${t("overview.openBoard")}: ${t("overview.board")}`}>
      <Board model={model} mode="still" fallback={<span className="prev__fb" aria-hidden="true">{model.zones.map((z) => <span key={z.key} {...colorProps(z.look.color)} />)}</span>} />
      <span className="prev__l"><Icon name="target" />{t("overview.openBoard")}</span>
    </Link>
  );
}

function ZoneRow({ zone }: { zone: Zone }) {
  const t = useT();
  const { group } = zone;
  return (
    <li>
      <Link className="row" href={group ? `/devices?g=${group.id}` : "/guests"}>
        <span className="gbar" {...colorProps(zone.look.color)} />
        <span className="row__b">
          <span className="row__t">{zone.name}</span>
          <span className="row__m num">{t("overview.onlineOfLong", { on: zone.online, total: zone.members.length })}{group && ` · ${group.range_start} – ${group.range_end.replace(/^.*\./, ".")}`}</span>
        </span>
        {zone.blocked > 0 ? <Status state="down">{t("overview.nBlocked", { n: zone.blocked })}</Status> : <HoursTag hours={zone.hours} of="group" />}
        <Icon name="chevron" className="chev" />
      </Link>
    </li>
  );
}

function Today() {
  const t = useT();
  const format = useFormat();
  const events = useToday(5);
  return (
    <Section title={t("overview.today")} action={<Link href="/events">{t("common.all")}</Link>} foot={events?.length === 0 ? t("overview.nothingToday") : undefined}>
      {events && events.length > 0 && (
        <ol className="list">{events.map((e) => <li key={e.id} className="ev" data-s={eventState(e.type)}><time className="num" dateTime={e.ts}>{format.time(e.ts)}</time><span>{describeEvent(e, t, format)}</span></li>)}</ol>
      )}
    </Section>
  );
}

function SystemList() {
  const t = useT();
  const format = useFormat();
  const { settings: { status, network, sync_mode } } = useSettings();
  const { features } = useFeatures();
  const { data: windows } = useResource<MaintenanceWindow[]>("/maintenance-windows");
  const pill = providerPill(features, sync_mode);
  const next = nextScanIn(status.last_sweep_at, network.sweep_interval_s, useNow(1000));
  const maintenance = windows?.find((w) => w.enabled);
  return (
    <Section title="Janus">
      <ul className="list">
        <KvRow label={t("shell.networkProvider")}><Status state={pill.state}>{t(pill.key, { name: pill.name ?? "" })}</Status></KvRow>
        <KvRow label={t("overview.scanner")}><Status state={status.sentinel_down_since ? "down" : "ok"}>{network.sentinel_interface || "—"}</Status></KvRow>
        {maintenance && <KvRow label={t("overview.maintenance")}>{format.daysMask(maintenance.days)} {maintenance.start_time.slice(0, 5)}</KvRow>}
        {next !== null && <KvRow label={t("overview.nextScan")}><span className="num" suppressHydrationWarning>{next === 0 ? t("overview.scanning") : t("overview.inSeconds", { n: next })}</span></KvRow>}
      </ul>
    </Section>
  );
}
