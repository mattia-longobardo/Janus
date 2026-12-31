"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";

import { DialogsProvider } from "@/components/kit/dialogs";
import { Palette, PhoneSearch } from "@/components/shell/search";
import { Rail } from "@/components/shell/rail";
import { CanEditProvider } from "@/lib/can-edit";
import { FeaturesProvider } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";
import { SettingsProvider } from "@/lib/settings-context";
import { ShellContext } from "@/lib/shell-context";
import type { AppSettings, Counts, Features } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

/** What surrounds every page: menu, search, dialogs and the data all pages share. */
export function Shell({ children, user, canEdit, settings, features }: {
  children: ReactNode;
  user: string;
  canEdit: boolean;
  /** Read on the server, so the menu and pages paint complete (the providers refresh them after mounting). */
  settings?: AppSettings;
  features?: Features;
}) {
  const t = useT();
  const phone = usePhone();
  const [searching, setSearching] = useState(false);
  // The three counters in one small call; it also tells when Janus stops answering.
  const { data: counts, offline } = useResource<Counts>("/counts", { refreshMs: 10_000 });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      setSearching(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const shell = useMemo(() => ({ user, counts, offline, openSearch: () => setSearching(true) }), [user, counts, offline]);
  return (
    <SettingsProvider initial={settings}>
      <FeaturesProvider initial={features}>
        <CanEditProvider value={canEdit}>
          <ShellContext.Provider value={shell}>
            <div data-layout={phone ? "phone" : "desktop"}>
              <DialogsProvider>
                <a href="#content" className="skip">{t("shell.skip")}</a>
                {!phone && <Rail />}
                {children}
                {searching && (phone ? <PhoneSearch onClose={() => setSearching(false)} /> : <Palette onClose={() => setSearching(false)} />)}
              </DialogsProvider>
            </div>
          </ShellContext.Provider>
        </CanEditProvider>
      </FeaturesProvider>
    </SettingsProvider>
  );
}
