"use client";

import { useState } from "react";

import { api, errorText } from "@/lib/api";
import { translateBackend } from "@/lib/backend-text";
import { useT } from "@/lib/i18n";
import { isKey } from "@/lib/i18n/messages";
import type { State } from "@/lib/status";

export interface PreflightCheck {
  name: string;
  ok: boolean | null;
  detail: string;
  blocking: boolean;
}

export interface PreflightReport {
  ready: boolean;
  checks: PreflightCheck[];
  plan: { to_add?: number; to_remove?: number; unmanaged?: number };
}

export type CheckRow = { id: string; name: string; state: State; result: string; detail: string };

const TONE = { passed: "ok", info: "off", fix: "down" } as const;

function outcome(check: PreflightCheck): keyof typeof TONE {
  if (check.ok) return "passed";
  return check.blocking ? "fix" : "info";
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The read-only checks before Pi-hole takes over DHCP. They run on request: they call Pi-hole. */
export function usePreflight() {
  const t = useT();
  const [report, setReport] = useState<PreflightReport>();
  const [failure, setFailure] = useState<unknown>();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    setFailure(undefined);
    try {
      setReport(await api.get<PreflightReport>("/providers/pihole/preflight"));
    } catch (err) {
      setFailure(err);
    } finally {
      setBusy(false);
    }
  }

  const rows = report?.checks.map<CheckRow>((check) => {
    const result = outcome(check);
    const key = `network.checks.name.${check.name}`;
    return { id: check.name, name: isKey(key) ? t(key) : check.name, state: TONE[result], result: t(`network.checks.${result}`), detail: sentence(translateBackend(check.detail, t)) };
  });
  return { rows, ready: report?.ready ?? false, toFix: rows?.filter((r) => r.state === "down").length ?? 0, error: failure === undefined ? undefined : errorText(failure, t), busy, run };
}
