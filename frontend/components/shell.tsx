"use client";

import { Menu } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Logo, Sidebar } from "@/components/sidebar";
import { FeaturesProvider } from "@/lib/features";
import { SettingsProvider } from "@/lib/settings-context";

export function Shell({
  children,
  user,
}: {
  children: ReactNode;
  user: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <SettingsProvider>
      <FeaturesProvider>
        <a href="#main" className="skip-link">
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
                aria-expanded={open}
                className="flex size-11 items-center justify-center rounded-lg hover:bg-card2"
              >
                <Menu className="size-5" />
              </button>
            </header>
            <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1560px] px-4 pb-12 pt-5 outline-none lg:px-8 lg:pt-7">
              {children}
            </main>
          </div>
        </div>
      </FeaturesProvider>
    </SettingsProvider>
  );
}
