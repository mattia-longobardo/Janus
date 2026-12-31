"use client";

import type { GuestsState } from "@/components/guests/use-guests";
import { Banner } from "@/components/kit/states";
import { translateBackend } from "@/lib/backend-text";
import { useT } from "@/lib/i18n";

/** What is wrong with the guest pool, when something is. */
export function GuestNotices({ state }: { state: Pick<GuestsState, "poolMissing" | "poolError" | "provider"> }) {
  const t = useT();
  if (!state.poolMissing && !state.poolError) return null;
  return (
    <div className="banners">
      {state.poolMissing && <p className="note note--warn">{t("guests.poolMissing")}</p>}
      {state.poolError && <Banner title={t("guests.poolError", { provider: state.provider })}><span className="wrap">{translateBackend(state.poolError, t)}</span></Banner>}
    </div>
  );
}
