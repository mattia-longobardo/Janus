"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { HoursTag } from "@/components/hours";
import { Icon } from "@/components/icons";
import { Btn, SelectField, Status } from "@/components/kit/basics";
import { useDialogs } from "@/components/kit/dialogs";
import { LinkKind } from "@/components/map/link-kind";
import { ancestors } from "@/components/map/tree";
import type { LayoutState } from "@/components/map/use-layout";
import type { MapState } from "@/components/map/use-map";
import { errorText } from "@/lib/api";
import { deviceIp } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { issueText } from "@/lib/issues";
import { stateOf } from "@/lib/status";
import type { Device, MapLink } from "@/lib/types";

/** Details of the selected device, and its uplink. `focus`: opened with the keyboard, so the panel takes the focus. */
export function SidePanel({ device, state, layout, focus, onClose, onOpen, onRelayout }: {
  device: Device; state: MapState; layout: LayoutState; focus: boolean; onClose: () => void; onOpen: () => void; onRelayout: () => void;
}) {
  const t = useT();
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { if (focus) panel.current?.focus(); }, [focus]);
  const status = stateOf(device);
  return (
    <aside ref={panel} className="mside" tabIndex={-1} aria-label={device.name || t("common.unnamed")} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="card__h">
        <h2 className="card__t">{device.name || t("common.unnamed")}</h2><span className="sp" />
        <button type="button" className="mside__x" aria-label={t("map.closePanel")} onClick={onClose}><Icon name="close" /></button>
      </div>
      <dl className="kv">
        <dt>{t("common.status")}</dt><dd><Status state={status}>{t(`common.state.${status}`)}</Status> <HoursTag hours={device.hours} /></dd>
        <dt>IP</dt><dd className="num">{deviceIp(device) ?? "—"}</dd>
        <dt>{t("common.group")}</dt><dd>{state.groupName(device)}</dd>
      </dl>
      {device.issues.length > 0 && <ul className="mside__i">{device.issues.map((issue, i) => <li key={i}><Icon name="warning" />{issueText(issue, t)}</li>)}</ul>}
      <Uplink device={device} state={state} layout={layout} onRelayout={onRelayout} />
      <p className="card__f"><Link href={`/devices/${device.id}`} onClick={onOpen}>{t("map.openDevice")}</Link></p>
    </aside>
  );
}

function Uplink({ device, state, layout, onRelayout }: { device: Device; state: MapState; layout: LayoutState; onRelayout: () => void }) {
  const t = useT();
  const { toast } = useDialogs();
  const { devices, links, topo, up } = state;
  const current = up.get(device.id);
  const saved = { parentId: current?.link ? current.parentId : "", kind: current?.link?.kind ?? "wired" };
  const [draft, setDraft] = useState<typeof saved | null>(null);
  const [busy, setBusy] = useState(false);
  const { parentId, kind } = draft ?? saved;
  const changed = parentId !== saved.parentId || (parentId !== "" && kind !== saved.kind);

  if (topo.role.get(device.id) === "gateway") return null;
  if (device.access === "pending") return <p className="mside__n">{t("map.uplinkPending")}</p>;

  async function apply(old: MapLink | null, next: Omit<MapLink, "id"> | null, done: string) {
    setBusy(true);
    try {
      await layout.replaceLink(old, next);
      setDraft(null);
      toast(done);
      onRelayout();
    } catch (err) {
      toast(t("common.changeFailed", { reason: errorText(err, t) }));
      await state.reloadMap();
    } finally {
      setBusy(false);
    }
  }

  // A device cannot hang from something that already hangs from it.
  const options = devices.filter((d) => d.id !== device.id && d.access !== "pending" && !ancestors(d.id, up).includes(device.id)).sort((a, b) => a.name.localeCompare(b.name));
  const network = options.filter((d) => ["gateway", "infra"].includes(topo.role.get(d.id) ?? ""));
  const used = new Set([...up.values()].map((u) => u.link?.id));
  const extra = links.filter((l) => !used.has(l.id) && (l.source_id === device.id || l.target_id === device.id));
  const item = (d: Device) => <option key={d.id} value={d.id}>{d.name || d.mac}</option>;

  return (
    <div className="mside__f">
      <SelectField label={t("map.uplink")} hint={t("map.uplinkHint")} value={parentId} disabled={busy} onChange={(e) => setDraft({ parentId: e.target.value, kind })}>
        <option value="">{t(topo.role.get(device.id) === "infra" && !current?.link ? "map.uplinkRouter" : "map.uplinkNone")}</option>
        {network.length > 0 && <optgroup label={t("map.uplinkNetwork")}>{network.map(item)}</optgroup>}
        <optgroup label={t("map.uplinkOther")}>{options.filter((d) => !network.includes(d)).map(item)}</optgroup>
      </SelectField>
      {parentId !== "" && <LinkKind value={kind} disabled={busy} onChange={(next) => setDraft({ parentId, kind: next })} />}
      {changed && (
        <div className="mside__a">
          <Btn size="sm" disabled={busy} onClick={() => setDraft(null)}>{t("common.cancel")}</Btn>
          <Btn
            size="sm" kind="primary" write busy={busy}
            onClick={() => void apply(current?.link ?? null, parentId ? { source_id: parentId, target_id: device.id, kind, label: current?.link?.label ?? null } : null, t("map.uplinkSaved"))}
          >
            {t("common.save")}
          </Btn>
        </div>
      )}
      {extra.length > 0 && (
        <div className="fld">
          <span className="mside__l">{t("map.otherLinks")}</span>
          {extra.map((l) => {
            const name = devices.find((d) => d.id === (l.source_id === device.id ? l.target_id : l.source_id))?.name ?? "—";
            return (
              <div key={l.id} className="mside__e">
                <span>{name} · {t(`map.${l.kind}`)}</span>
                <Btn size="sm" kind="ghost" write disabled={busy} aria-label={t("map.removeLink", { name })} onClick={() => void apply(l, null, t("map.linkRemoved"))}>{t("common.remove")}</Btn>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
