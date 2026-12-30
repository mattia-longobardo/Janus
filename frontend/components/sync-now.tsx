"use client";

import { RefreshCw } from "lucide-react";
import { useState } from "react";

import { Button, Notice } from "@/components/ui";
import { ApiError, api, errorText } from "@/lib/api";
import { authClient } from "@/lib/auth/client";
import { isAdmin } from "@/lib/auth/roles";
import { useFeatures } from "@/lib/features";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";

type Diff = { to_add: string[]; to_remove: string[]; failed: string[] };

const count = (d: Diff) => `${d.to_add.length} to add, ${d.to_remove.length} to remove${d.failed.length ? `, ${d.failed.length} refused` : ""}`;

/**
 * Push the reservations to the DHCP provider now instead of waiting for the next reconcile (feature 6).
 * Admins only, and only with a DHCP provider that takes reservations. In dry-run it never writes: it shows what the
 * provider would receive and says how to enable writes.
 */
export function SyncNow({ hint = "The DHCP provider gets these changes at the next sync (within 5 minutes)." }: { hint?: string }) {
  const { data } = authClient.useSession();
  const { settings, reload } = useSettings();
  const { features } = useFeatures();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "info" | "success" | "error"; text: string }>();
  const role = (data?.user as { role?: string | null } | undefined)?.role;
  if (!isAdmin(role) || !hasCapability(features, "dhcp", "reservations")) return null;
  const dryRun = settings.sync_mode !== "apply";

  async function run() {
    setBusy(true);
    setResult(undefined);
    try {
      if (dryRun) {
        const plan = await api.get<Diff>("/sync/plan");
        setResult({ tone: "info", text: `Dry-run: nothing was written. The provider would get ${count(plan)}. Switch Enforcement to apply in Settings → Access control to write.` });
      } else {
        const done = await api.post<Diff>("/sync/apply");
        setResult({ tone: done.failed.length ? "error" : "success", text: `Synced: ${count(done)}.` });
      }
    } catch (err) {
      // 409: the mode switched to dry-run meanwhile; reload so the button explains the dry-run next time.
      if (err instanceof ApiError && err.status === 409) void reload();
      setResult({ tone: "error", text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-3.5 py-2.5">
        <span className="text-[13px] text-muted">{dryRun ? "Enforcement is in dry-run: Sync now only shows what would change." : hint}</span>
        <Button onClick={() => void run()} disabled={busy}>
          <RefreshCw className="size-4" aria-hidden />
          {dryRun ? "Preview sync" : "Sync now"}
        </Button>
      </div>
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
    </div>
  );
}
