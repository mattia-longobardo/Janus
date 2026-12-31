"use client";

import { useMemo } from "react";

import { makeFormat, type Format } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useSettings } from "@/lib/settings-context";

export function useFormat(): Format {
  const { lang, t } = useI18n();
  const { timezone, time_format } = useSettings().settings;
  return useMemo(() => makeFormat(lang, t, timezone, time_format), [lang, t, timezone, time_format]);
}
