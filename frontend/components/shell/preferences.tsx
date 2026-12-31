"use client";

import { useSyncExternalStore } from "react";

import { RadioGroup } from "@/components/kit/basics";
import { useI18n, useSetLang } from "@/lib/i18n";
import type { Lang } from "@/lib/i18n";
import { applyTheme, readTheme, THEME_EVENT, type ThemeChoice } from "@/lib/theme";

const LANGUAGES: { value: Lang; short: string; name: string }[] = [
  { value: "en", short: "EN", name: "English" },
  { value: "it", short: "IT", name: "Italiano" },
];

/** Two buttons, each in its own language, so nobody has to read the other one to switch. */
export function LangSwitch({ long = false }: { long?: boolean }) {
  const { t, lang } = useI18n();
  const setLang = useSetLang();
  return (
    <div className="lang" role="group" aria-label={t("shell.language")}>
      {LANGUAGES.map((l) => (
        <button key={l.value} type="button" lang={l.value} aria-pressed={lang === l.value} aria-label={long ? undefined : `${l.short} ${l.name}`} onClick={() => lang !== l.value && setLang(l.value)}>
          {long ? l.name : l.short}
        </button>
      ))}
    </div>
  );
}

function subscribe(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange);
  return () => window.removeEventListener(THEME_EVENT, onChange);
}

export function useTheme(): [ThemeChoice, (choice: ThemeChoice) => void] {
  return [useSyncExternalStore(subscribe, readTheme, () => "system" as const), applyTheme];
}

/** System, light or dark; saved in this browser. */
export function ThemePicker({ className = "seg3" }: { className?: string }) {
  const { t } = useI18n();
  const [theme, setTheme] = useTheme();
  return (
    <RadioGroup<ThemeChoice>
      label={t("shell.theme")}
      className={className}
      value={theme}
      onChange={setTheme}
      write={false}
      options={[
        { value: "system", label: t("shell.theme.system") },
        { value: "light", label: t("shell.theme.light") },
        { value: "dark", label: t("shell.theme.dark") },
      ]}
    />
  );
}
