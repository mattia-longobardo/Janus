"use client";

import Link from "next/link";

import type { Zone } from "@/components/board/model";
import { HoursTag } from "@/components/hours";
import { useToday, toHandle } from "@/components/overview/data";
import { ProblemItem, RequestItem } from "@/components/overview/requests";
import { colorProps } from "@/lib/colors";
import { describeEvent } from "@/lib/events";
import { ipSortKey } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { Look } from "@/lib/look";
import type { Device, Group } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

const SHOWN = 4;

export const rangeSize = (group: Pick<Group, "range_start" | "range_end">): number => ipSortKey(group.range_end) - ipSortKey(group.range_start) + 1;

/** First view of the panel: what to handle, the groups, what happened today. */
export function Feed({ devices, zones, look, quarantined, onZone, onDevice, onChanged }: {
  devices: Device[]; zones: Zone[]; look: (device: Device) => Look; quarantined: boolean;
  onZone: (key: string) => void; onDevice: (device: Device) => void; onChanged: () => void;
}) {
  const t = useT();
  const groups = zones.flatMap((z) => (z.group ? [z.group] : []));
  const { pending, problems } = toHandle(devices);
  const total = pending.length + problems.length;
  return (
    <>
      <div className="panel__h"><h2>{t("overview.toHandle")} <span className="num muted">{total}</span></h2><span className="sp" />{pending.length > 0 && <Link href="/pending" className="small">{t("overview.allPending")}</Link>}</div>
      {total === 0 && <p className="panel__e">{t("overview.nothing")}</p>}
      <ul className="feed">
        {pending.slice(0, SHOWN).map((d) => <RequestItem key={d.id} device={d} groups={groups} quarantined={quarantined} onDone={onChanged} />)}
        {pending.length > SHOWN && <li className="feed__more"><Link href="/pending">{t("overview.morePending", { n: pending.length - SHOWN })}</Link></li>}
        {problems.slice(0, SHOWN).map((d) => <ProblemItem key={d.id} device={d} icon={look(d).icon} onOpen={() => onDevice(d)} />)}
        {problems.length > SHOWN && <li className="feed__more"><Link href="/devices?s=issues">{t("overview.moreProblems", { n: problems.length - SHOWN })}</Link></li>}
      </ul>
      <hr />
      <div className="panel__h"><h2>{t("overview.groupsLabel")}</h2><span className="sp" /><Link href="/groups" className="small">{t("overview.manage")}</Link></div>
      {zones.length === 0 ? <p className="panel__e">{t("overview.noGroups")}</p> : <GroupTable zones={zones} onZone={onZone} />}
      <hr />
      <Today />
    </>
  );
}

function GroupTable({ zones, onZone }: { zones: Zone[]; onZone: (key: string) => void }) {
  const t = useT();
  return (
    <table className="gt">
      <thead><tr><th>{t("common.group")}</th><th className="r">{t("overview.online")}</th><th className="r">{t("overview.addresses")}</th><th>{t("common.access")}</th></tr></thead>
      <tbody>
        {zones.map((z) => (
          <tr key={z.key}>
            <td><button type="button" className="row" onClick={() => onZone(z.key)}><i className="gc" aria-hidden="true" {...colorProps(z.look.color)} /><span>{z.name}</span></button></td>
            <td className="r num">{z.online}/{z.members.length}</td>
            <td className="r num">{z.group ? `${z.members.length}/${rangeSize(z.group)}` : "—"}</td>
            <td>{z.hours && z.hours.state !== "on" ? <HoursTag hours={z.hours} of="group" /> : t(`common.access.${z.group?.default_access ?? "guest"}`)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Today() {
  const t = useT();
  const format = useFormat();
  const events = useToday(8);
  return (
    <>
      <div className="panel__h"><h2>{t("overview.today")}</h2><span className="sp" /><Link href="/events" className="small">{t("overview.log")}</Link></div>
      {events?.length === 0 && <p className="panel__e">{t("overview.nothingToday")}</p>}
      {events && events.length > 0 && (
        <ol className="ev">{events.map((e) => <li key={e.id}><time className="num" dateTime={e.ts}>{format.time(e.ts)}</time><span>{describeEvent(e, t, format)}</span></li>)}</ol>
      )}
    </>
  );
}
