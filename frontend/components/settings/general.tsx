"use client";

import { useEffect, useMemo, useState } from "react";

import { PartError, useFormPart } from "@/components/settings/form";
import { Block } from "@/components/settings/parts";
import { zoneLabel } from "@/components/settings/schedule";
import { SelectField } from "@/components/kit/basics";
import { LangSwitch, ThemePicker } from "@/components/shell/preferences";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings-context";
import type { AppSettings } from "@/lib/types";

type General = Pick<AppSettings, "timezone" | "time_format" | "language">;

export function GeneralSection() {
  const t = useT();
  const { settings, reload } = useSettings();
  const [draft, setDraft] = useState<Partial<General>>({});
  const saved: General = { timezone: settings.timezone, time_format: settings.time_format, language: settings.language ?? "en" };
  const value = { ...saved, ...draft };
  const patch = Object.fromEntries(Object.entries(draft).filter(([key, v]) => saved[key as keyof General] !== v));
  const error = useFormPart("general", {
    changes: Object.keys(patch).length,
    save: async () => {
      await api.put("/settings", patch);
      await reload();
      setDraft({});
    },
    reset: () => setDraft({}),
  });

  // Node and the browser ship different ICU zone lists and labels: build the list after hydration only (bug #1).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const zones = useMemo(() => {
    const list = mounted && typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
    const all = list.includes(settings.timezone) ? list : [settings.timezone, ...list];
    const now = new Date();
    return all.map((zone) => ({ zone, label: mounted ? zoneLabel(zone, now) : zone }));
  }, [settings.timezone, mounted]);

  return (
    <>
      <Block>
        <PartError id="general" error={error} />
        <div className="fgrid">
          <SelectField label={t("settings.timezone")} hint={t("settings.timezoneHint")} value={value.timezone} onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}>
            {zones.map(({ zone, label }) => <option key={zone} value={zone}>{label}</option>)}
          </SelectField>
          <SelectField label={t("settings.timeFormat")} value={value.time_format} onChange={(e) => setDraft({ ...draft, time_format: e.target.value as General["time_format"] })}>
            <option value="24h">{t("settings.h24")}</option>
            <option value="12h">{t("settings.h12")}</option>
          </SelectField>
          <SelectField label={t("settings.instanceLanguage")} hint={t("settings.instanceLanguageHint")} value={value.language} onChange={(e) => setDraft({ ...draft, language: e.target.value as General["language"] })}>
            <option value="en">{t("settings.english")}</option>
            <option value="it">{t("settings.italian")}</option>
          </SelectField>
        </div>
      </Block>
      <Block>
        <div className="fgrid">
          <div className="fld"><span aria-hidden="true">{t("shell.theme")}</span><ThemePicker /><small>{t("settings.themeHint")}</small></div>
          <div className="fld lang--l"><span aria-hidden="true">{t("shell.language")}</span><LangSwitch long /><small>{t("settings.languageHint")}</small></div>
        </div>
      </Block>
    </>
  );
}
