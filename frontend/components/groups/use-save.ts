"use client";

import { useCallback } from "react";

import { guestChanges, type GuestDraft, type PoolField } from "@/components/groups/draft";
import { ApiError, api, errorText } from "@/lib/api";
import { translateBackend } from "@/lib/backend-text";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings-context";
import type { GuestSettings } from "@/lib/types";

export type GuestSaveError = { text: string; field?: PoolField; poolSaved: boolean };

/** Saves the guests: the pool first, so a refused pool changes nothing else. Resolves to what went wrong, or null. */
export function useSaveGuests() {
  const t = useT();
  const { settings, reload: reloadSettings } = useSettings();
  const { reload: reloadFeatures } = useFeatures();
  return useCallback(async (draft: GuestDraft, saved: GuestSettings): Promise<GuestSaveError | null> => {
    const changes = guestChanges(draft, saved, settings.network);
    let poolSaved = false;
    try {
      if (Object.keys(changes.network).length) {
        await api.put("/settings", { network: changes.network });
        poolSaved = true;
      }
      if (Object.keys(changes.settings).length) await api.put("/guests/settings", changes.settings);
      return null;
    } catch (err) {
      // The API starts the sentence with the field it refuses.
      const refused = !poolSaved && err instanceof ApiError && err.status === 422 ? /^(guest_start|guest_end):\s*(.*)$/s.exec(err.message) : null;
      return refused ? { poolSaved, field: refused[1] as PoolField, text: translateBackend(refused[2], t) } : { poolSaved, text: errorText(err, t) };
    } finally {
      // The pool also changes the settings and a flag in the features.
      await Promise.all([reloadSettings(), reloadFeatures()]);
    }
  }, [settings.network, reloadSettings, reloadFeatures, t]);
}
