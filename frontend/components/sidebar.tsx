"use client";

import clsx from "clsx";
import { LogOut, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Led, type LedState } from "@/components/ui";
import { logout } from "@/lib/auth-actions";
import { describeDays } from "@/lib/days";
import { useFeatures } from "@/lib/features";
import { relativeTime } from "@/lib/format";
import { type NavItem, visibleNav } from "@/lib/nav";
import { providerNav, providerPill } from "@/lib/provider-status";
import { nextScanIn, useNow } from "@/lib/use-now";
import { useSettings } from "@/lib/settings-context";
import type { Device, MaintenanceWindow } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      {/* Two faces of one gate, drawn flat in one colour. */}
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <path d="M10 3.2A9 9 0 0 0 10 20.8" />
        <path d="M14 3.2a9 9 0 0 1 0 17.6" />
        <path d="M12 7v10" />
      </svg>
      <span className="font-display text-lg font-medium">Janus</span>
    </span>
  );
}

const PILL_LED: Record<string, LedState> = { "bg-ok": "on", "bg-bad": "bad", "bg-accent": "off", "bg-muted": "off" };

export function Sidebar({ open, onClose, user }: { open: boolean; onClose: () => void; user: string }) {
  const pathname = usePathname();
  const { settings } = useSettings();
  const { features } = useFeatures();
  const { data: devices } = useResource<Device[]>("/devices", { refreshMs: 15_000 });
  // /devices leaves guests out. The plain device list is lighter than /guests, which also works out every expiry.
  const { data: guests } = useResource<Device[]>(features?.guests?.enabled ? "/devices?access=guest" : null, { refreshMs: 15_000 });
  const now = useNow(1000);
  const nextScan = nextScanIn(settings.status.last_sweep_at, settings.network.sweep_interval_s, now);
  const { data: windows } = useResource<MaintenanceWindow[]>("/maintenance-windows");
  const maint = windows?.find((w) => w.enabled);
  const { status } = settings;
  const pill = providerPill(features, settings.sync_mode);
  const counts: Record<NonNullable<NavItem["count"]>, number> = {
    all: devices?.filter((d) => d.access !== "pending" && d.access !== "guest").length ?? 0,
    pending: devices?.filter((d) => d.access === "pending").length ?? 0,
    guests: guests?.length ?? 0,
  };
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  // Items that wait for /api/features go in a second list below the fixed ones: when they appear nothing above or
  // beside them moves (no layout shift).
  const items = visibleNav(features, providerNav(features));
  const fixed = items.filter((i) => !i.requires && !i.href.startsWith("/integrations/"));
  const later = items.filter((i) => !fixed.includes(i));
  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    const count = item.count ? counts[item.count] : undefined;
    const active = isActive(item.href);
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={onClose}
          aria-current={active ? "page" : undefined}
          className={clsx(
            "grid h-10 grid-cols-[18px_1fr_auto] items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors",
            active ? "bg-card text-text shadow-[inset_0_0_0_1px_var(--line)]" : "text-text2 hover:bg-card2 hover:text-text",
          )}
        >
          <Icon className="size-[18px] text-muted" strokeWidth={1.5} aria-hidden />
          <span className="truncate">{item.label}</span>
          {count !== undefined && count > 0 && (
            <span className={clsx("font-mono text-xs", item.count === "pending" ? "text-accent-text" : "text-muted")}>{count}</span>
          )}
        </Link>
      </li>
    );
  };

  return (
    <>
      {open && <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={onClose} />}
      <nav
        aria-label="Main"
        className={clsx(
          "fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col gap-6 overflow-y-auto border-r border-line bg-side px-3 py-5 transition-transform duration-300 lg:sticky lg:top-0 lg:h-dvh lg:w-[248px] lg:translate-x-0",
          open ? "translate-x-0 shadow-2xl" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between px-2">
          <Logo />
          <button type="button" aria-label="Close menu" className="flex size-11 items-center justify-center rounded-lg hover:bg-card2 lg:hidden" onClick={onClose}>
            <X className="size-5" />
          </button>
        </div>
        <div className="flex flex-col gap-0.5">
          <ul className="flex flex-col gap-0.5">{fixed.map(renderItem)}</ul>
          {later.length > 0 && <ul className="mt-3 flex flex-col gap-0.5 border-t border-line pt-3">{later.map(renderItem)}</ul>}
        </div>
        <div className="mt-auto flex flex-col gap-2 border-t border-line px-2.5 pt-3 text-[13px] text-text2">
          <span className="flex items-center gap-2">
            <Led state={PILL_LED[pill.tone] ?? "off"} />
            {pill.text}
          </span>
          <span className="flex items-center gap-2">
            <Led state={status.sentinel_down_since ? "bad" : "on"} />
            <span className="min-w-0 truncate">
              ARP scanner on <span className="font-mono">{settings.network.sentinel_interface || "no interface"}</span>
            </span>
          </span>
          {maint && (
            <span className="flex items-center gap-2">
              <Led state={status.maintenance_active ? "wait" : "off"} />
              Maintenance {describeDays(maint.days) === "Every day" ? "daily" : describeDays(maint.days).toLowerCase()} {maint.start_time}
            </span>
          )}
          <span className="text-xs text-text2">
            Last scan {relativeTime(status.last_sweep_at, now)}
            {nextScan ? `, ${nextScan}` : ""}
          </span>
          <form action={logout} className="flex items-center justify-between gap-2 border-t border-line pt-2">
            <span className="truncate text-xs text-text2">{user}</span>
            <button type="submit" aria-label="Sign out" title="Sign out" className="flex size-9 items-center justify-center rounded-md text-text2 hover:bg-card2 hover:text-text">
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </nav>
    </>
  );
}
