"use client";

import { useState } from "react";

import { ApiError, api, errorText } from "@/lib/api";
import { useCanEdit } from "@/lib/can-edit";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";

export type SyncDiff = { to_add: string[]; to_remove: string[]; failed: string[] };

/**
 * Push the reservations to the DHCP provider now instead of waiting for the next reconcile. Admins only, and only with
 * a provider that takes reservations. In dry-run it never writes: it shows what the provider would receive.
 */
export function SyncNow() {
  const t = useT();
  const canEdit = useCanEdit();
  const { settings, reload } = useSettings();
  const { features } = useFeatures();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ bad: boolean; text: string }>();
  if (!canEdit || !hasCapability(features, "dhcp", "reservations")) return null;
  const dryRun = settings.sync_mode !== "apply";

  async function run() {
    setBusy(true);
    setResult(undefined);
    try {
      const diff = dryRun ? await api.get<SyncDiff>("/sync/plan") : await api.post<SyncDiff>("/sync/apply");
      const n = { added: diff.to_add.length, removed: diff.to_remove.length, failed: diff.failed.length };
      setResult({ bad: n.failed > 0, text: t(n.failed ? "settings.sync.doneFailed" : dryRun ? "settings.sync.dry" : "settings.sync.done", n) });
    } catch (err) {
      // 409: the mode switched to dry-run meanwhile; reload so the button explains the dry-run next time.
      if (err instanceof ApiError && err.status === 409) void reload();
      setResult({ bad: true, text: errorText(err, t) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="acts2 sync">
      <button type="button" className="xb" disabled={busy} aria-busy={busy || undefined} onClick={() => void run()}>
        {busy && <span className="spin" aria-hidden="true" />}
        {t(dryRun ? "settings.sync.preview" : "settings.sync.now")}
      </button>
      <small aria-live="polite" className={result?.bad ? "err" : undefined}>{result?.text ?? t(dryRun ? "settings.sync.hintDry" : "settings.sync.hint")}</small>
    </div>
  );
}
