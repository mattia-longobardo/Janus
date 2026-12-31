"use client";

import { useMemo, useState } from "react";

import { useDialogs } from "@/components/kit/dialogs";
import { api, errorText } from "@/lib/api";
import { useFeatures } from "@/lib/features";
import { newGuestExpiry, sortGuests } from "@/lib/guests";
import { useT } from "@/lib/i18n";
import { hasCapability } from "@/lib/provider-status";
import type { ExpiryInput, Guest, GuestRules } from "@/lib/types";
import { useNow } from "@/lib/use-now";
import { useResource } from "@/lib/use-resource";

/** Guests, soonest to leave first, with the general rules and what can be done to one. */
export function useGuests() {
  const t = useT();
  const { confirm, toast } = useDialogs();
  const { features } = useFeatures();
  const res = useResource<Guest[]>("/guests", { refreshMs: 30_000 });
  const rules = useResource<GuestRules>("/guests/settings").data;
  const now = useNow(30_000);
  const guests = useMemo(() => sortGuests(res.data ?? []), [res.data]);

  async function run(call: () => Promise<unknown>, done: string): Promise<boolean> {
    try {
      await call();
      toast(done);
      return true;
    } catch (err) {
      toast(t("common.changeFailed", { reason: errorText(err, t) }));
      return false;
    }
  }

  return {
    ...res, guests, rules, now,
    // Without a pool a provider with a quarantine range hands guests an address from it. They still get the gateway:
    // it is withheld only from unknown devices.
    poolMissing: features?.guests?.pool === false && hasCapability(features, "dhcp", "quarantine"),
    poolError: features?.guests?.pool_error ?? null,
    provider: features?.providers?.dhcp?.label ?? "DHCP",
    setExpiry: (guest: Guest, input: ExpiryInput) => run(() => api.patch(`/guests/${guest.id}`, input), t("guests.updated", { name: guest.name })),
    remove: async (guest: Guest) =>
      (await confirm({ title: t("guests.removeConfirm", { name: guest.name }), text: t("guests.removeText"), action: t("common.remove"), danger: true })) &&
      run(() => api.del(`/guests/${guest.id}`), t("guests.removed", { name: guest.name })),
  };
}

export type GuestsState = ReturnType<typeof useGuests>;

/** The form for a new guest: MAC, name and expiry. */
export function useNewGuest(onDone: () => void) {
  const t = useT();
  const { toast } = useDialogs();
  const [mac, setMac] = useState("");
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState<ExpiryInput>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api.post("/guests", { mac: mac.trim(), name: name.trim(), ...newGuestExpiry(expiry) });
      toast(t("guests.added", { name: name.trim() }));
      onDone();
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  }
  return { mac, setMac, name, setName, setExpiry, error, busy, save };
}
