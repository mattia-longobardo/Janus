"use client";

import { useState } from "react";

import { useDialogs } from "@/components/kit/dialogs";
import { api, errorText } from "@/lib/api";
import { useFeatures } from "@/lib/features";
import { useT, type Key } from "@/lib/i18n";
import type { ChannelDelivery, NotifySettings, Rule } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

export type Channel = "email" | "gotify";
export const CHANNELS: readonly Channel[] = ["email", "gotify"];
export type NotifyView = { settings: NotifySettings; rules: Rule[]; delivery?: Record<Channel, ChannelDelivery> };

/** 0–10 of Gotify in words. */
export function priorityName(priority: number): Key {
  if (priority <= 0) return "notifications.prio.silent";
  if (priority <= 3) return "notifications.prio.low";
  if (priority <= 7) return "notifications.prio.normal";
  return priority <= 9 ? "notifications.prio.high" : "notifications.prio.max";
}

/** True when the most recent outcome of the channel is a failure. */
export function failingNow(status: ChannelDelivery | undefined): boolean {
  if (!status?.last_failure_at) return false;
  return !status.last_success_at || Date.parse(status.last_failure_at) > Date.parse(status.last_success_at);
}

/** What both layouts show and change; every change is saved at once and goes back if the server refuses it. */
export function useNotifications() {
  const t = useT();
  const { toast } = useDialogs();
  const { features } = useFeatures();
  const { data, error, reload, setData } = useResource<NotifyView>("/notifications");
  const [tests, setTests] = useState<Partial<Record<Channel, { busy: boolean; bad?: boolean; text: string }>>>({});

  async function send(next: NotifyView, call: () => Promise<unknown>) {
    const before = data;
    setData(next);
    try {
      await call();
      toast(t("common.saved"));
    } catch (err) {
      setData(before);
      toast(t("common.changeFailed", { reason: errorText(err, t) }));
    }
  }

  return {
    ready: CHANNELS.filter((c) => features?.notify?.[c]),
    loaded: features !== null,
    data,
    error,
    reload,
    tests,
    change(patch: Partial<NotifySettings>) {
      if (!data) return;
      const settings = { ...data.settings, ...patch };
      if (JSON.stringify(settings) === JSON.stringify(data.settings)) return;
      void send({ ...data, settings }, () => api.put("/notifications/settings", settings));
    },
    changeRule(rule: Rule) {
      if (!data) return;
      const priority = rule.priority === rule.default_priority ? null : rule.priority;
      void send({ ...data, rules: data.rules.map((r) => (r.event_type === rule.event_type ? rule : r)) },
        () => api.put("/notifications/rules", [{ event_type: rule.event_type, email: rule.email, gotify: rule.gotify, priority }]));
    },
    async test(channel: Channel) {
      const set = (value: { busy: boolean; bad?: boolean; text: string }) => setTests((all) => ({ ...all, [channel]: value }));
      set({ busy: true, text: t("notifications.testing") });
      try {
        await api.post(`/notifications/test/${channel}`);
        set({ busy: false, text: t("notifications.tested") });
      } catch (err) {
        set({ busy: false, bad: true, text: errorText(err, t) });
      }
    },
  };
}

export type Notifications = ReturnType<typeof useNotifications>;
