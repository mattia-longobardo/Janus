"use client";

import { Status } from "@/components/kit/basics";
import { PrioritySelect, ruleHint } from "@/components/notifications/parts";
import type { Channel } from "@/components/notifications/use-notifications";
import { useCanEdit } from "@/lib/can-edit";
import { eventState, eventTypeLabel } from "@/lib/events";
import { useT } from "@/lib/i18n";
import type { Rule } from "@/lib/types";

/** Desktop: every event by channel, with the priority on Gotify. Only the ready channels have a column. */
export function RulesTable({ rules, channels, onChange }: { rules: readonly Rule[]; channels: readonly Channel[]; onChange: (rule: Rule) => void }) {
  const t = useT();
  const canEdit = useCanEdit();
  const priority = channels.includes("gotify"); // only Gotify has priorities
  return (
    <div className="tw">
      <table className="dt ntf">
        <caption className="vh">{t("notifications.caption")}</caption>
        <thead><tr>
          <th scope="col">{t("notifications.event")}</th>
          {channels.map((c) => <th key={c} scope="col" className="cc">{t(`notifications.${c}`)}</th>)}
          {priority && <th scope="col">{t("notifications.priority")}</th>}
        </tr></thead>
        <tbody>
          {rules.map((rule) => {
            const name = eventTypeLabel(rule.event_type, t);
            const hint = ruleHint(rule.event_type, t);
            return (
              <tr key={rule.event_type} className="r">
                <th scope="row"><Status state={eventState(rule.event_type)}>{name}</Status>{hint && <small>{hint}</small>}</th>
                {channels.map((c) => (
                  <td key={c} className="cc">
                    <label className="tick"><input type="checkbox" checked={rule[c]} disabled={!canEdit} aria-label={t("notifications.via", { event: name, channel: t(`notifications.${c}`) })} onChange={(e) => onChange({ ...rule, [c]: e.target.checked })} /></label>
                  </td>
                ))}
                {priority && (
                  <td>
                    <PrioritySelect rule={rule} onChange={onChange} />
                    {rule.gotify && rule.priority !== rule.default_priority && <small>{t("notifications.prioCustom", { level: rule.default_priority })}</small>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
