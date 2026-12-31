"use client";

import { useMemo } from "react";

import { dayNames } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { LOCALE } from "@/lib/i18n/core";
import { daysLabel, minutes } from "@/lib/schedule";
import { useSettings } from "@/lib/settings-context";
import type { Schedule, Slot } from "@/lib/types";

/** Access hours in words: "Mon–Fri 08:00–19:00". */
export function useScheduleText() {
  const { t, lang } = useI18n();
  const hour12 = useSettings().settings.time_format === "12h";
  return useMemo(() => {
    const names = dayNames(lang, "short");
    const clock = new Intl.DateTimeFormat(LOCALE[lang], { hour: "2-digit", minute: "2-digit", hour12, timeZone: "UTC" });
    const time = (value: string) => (value ? clock.format(minutes(value) * 60_000) : "—");
    const slot = (s: Slot) => `${daysLabel(s.days, { every: t("hours.everyDay"), none: t("hours.noDay"), names })} ${time(s.from)}–${time(s.to)}`;
    return { time, slot, summary: (s: Schedule) => (s?.length ? s.map(slot).join(" · ") : t("hours.always")) };
  }, [t, lang, hour12]);
}
