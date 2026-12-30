"use client";

import { Menu } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Logo, Sidebar } from "@/components/sidebar";
import { FeaturesProvider } from "@/lib/features";
import { SettingsProvider } from "@/lib/settings-context";
import type { AppSettings, Features } from "@/lib/types";

export function Shell({
  children,
  user,
  settings,
  features,
}: {
  children: ReactNode;
  user: string;
  /** Read on the server, so the sidebar and pages paint complete (the providers refresh them after mounting). */
  settings?: AppSettings;
  features?: Features;
}) {
  const [open, setOpen] = useState(false);
  return (
    <SettingsProvider initial={settings}>
      <FeaturesProvider initial={features}>
        <a
          href="#content"
          className="sr-only rounded-lg border border-line2 bg-card px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
        >
          Skip to content
        </a>
        <div className="min-h-dvh lg:flex">
          <Sidebar open={open} onClose={() => setOpen(false)} user={user} />
          <div className="min-w-0 flex-1">
            <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-side px-4 lg:hidden">
              <Logo />
              <button
                type="button"
                aria-label="Open menu"
                onClick={() => setOpen(true)}
                className="flex size-11 items-center justify-center rounded-lg border border-line2"
              >
                <Menu className="size-5" />
              </button>
            </header>
            <main id="content" tabIndex={-1} className="mx-auto max-w-[1500px] px-4 py-6 outline-none lg:px-10 lg:py-9">
              {children}
            </main>
          </div>
        </div>
      </FeaturesProvider>
    </SettingsProvider>
  );
}
