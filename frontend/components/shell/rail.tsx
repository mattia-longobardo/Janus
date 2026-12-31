"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";

import { Icon, Mark } from "@/components/icons";
import { LangSwitch } from "@/components/shell/preferences";
import { Status } from "@/components/kit/basics";
import { logout } from "@/lib/auth-actions";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { isActive, SECTIONS, visibleNav, type NavItem } from "@/lib/nav";
import { providerNav, providerPill } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import { useShell } from "@/lib/shell-context";
import type { MaintenanceWindow } from "@/lib/types";
import { useFormat } from "@/lib/use-format";
import { nextScanIn, useNow } from "@/lib/use-now";
import { useResource } from "@/lib/use-resource";

/** The menu entries this installation has, with their counters. */
export function useNav(): (NavItem & { n: number })[] {
  const { features } = useFeatures();
  const { counts } = useShell();
  return useMemo(() => {
    const n = { all: counts?.devices ?? 0, pending: counts?.pending ?? 0, guests: counts?.guests ?? 0 };
    return visibleNav(features, providerNav(features)).map((item) => ({ ...item, n: item.count ? n[item.count] : 0 }));
  }, [features, counts]);
}

/** Desktop menu on glass: 232 px with labels, icons only from 768 to 1099 px. */
export function Rail() {
  const t = useT();
  const pathname = usePathname();
  const { openSearch } = useShell();
  const items = useNav();
  return (
    <nav className="rail lg" aria-label={t("shell.mainMenu")}>
      <Link className="rail__brand" href="/"><Mark /><span className="rail__l">Janus</span></Link>
      <button className="rail__search" type="button" aria-keyshortcuts="Control+K Meta+K" title={t("common.search")} onClick={openSearch}>
        <Icon name="search" /><span className="rail__l">{t("common.search")}</span><kbd className="rail__l">Ctrl K</kbd>
      </button>
      {SECTIONS.map((section) => {
        const list = items.filter((i) => i.section === section.id);
        if (!list.length) return null;
        return (
          <div key={section.id} className="rail__g">
            {section.label && <p className="rail__sec">{t(section.label)}</p>}
            {list.map((item) => (
              <Link key={item.href} className="rail__i" href={item.href} title={t(item.label)} aria-current={isActive(item.href, pathname) ? "page" : undefined}>
                <Icon name={item.icon} />
                <span className="rail__l">{t(item.label)}</span>
                {item.n > 0 && <span className={clsx("rail__n", item.count === "pending" && "is-wait")}><span className="vh">: </span>{item.n}</span>}
              </Link>
            ))}
          </div>
        );
      })}
      <span className="rail__sp" />
      <SystemStatus />
    </nav>
  );
}

function SystemStatus() {
  const t = useT();
  const format = useFormat();
  const { settings } = useSettings();
  const { features } = useFeatures();
  const { user } = useShell();
  const { data: windows } = useResource<MaintenanceWindow[]>("/maintenance-windows");
  const now = useNow(1000);
  const { status, network, timezone, sync_mode } = settings;
  const pill = providerPill(features, sync_mode);
  const next = nextScanIn(status.last_sweep_at, network.sweep_interval_s, now);
  const window = windows?.find((w) => w.enabled);
  return (
    <div className="sys" role="group" aria-label={t("shell.status")}>
      <p><Status state={pill.state}>{t(pill.key, { name: pill.name ?? "" })}</Status></p>
      <p><Status state={status.sentinel_down_since ? "down" : "ok"}>{t("shell.scanner", { iface: network.sentinel_interface || "—" })}</Status></p>
      {window && (
        <p><Status state={status.maintenance_active ? "wait" : "off"}>{t("shell.maintenance", { days: format.daysMask(window.days), time: window.start_time.slice(0, 5) })}</Status></p>
      )}
      {/* Server and browser clocks differ by the render time: the countdown may differ at hydration. */}
      <p className="sys__t num" suppressHydrationWarning>
        {status.last_sweep_at === null ? t("shell.lastScan", { ago: format.ago(null) }) : <ScanLine next={next} ago={format.ago(status.last_sweep_at, now)} />} · {timezone}
      </p>
      <form action={logout} className="sys__u"><span className="sys__n">{user}</span><LangSwitch /><button type="submit" className="sys__o">{t("shell.signOut")}</button></form>
    </div>
  );
}

function ScanLine({ next, ago }: { next: number | null; ago: string }) {
  const t = useT();
  const when = next === null ? "" : next === 0 ? t("shell.scanning") : next < 90 ? t("shell.nextScan", { n: next }) : t("shell.nextScanMin", { n: Math.round(next / 60) });
  return <span suppressHydrationWarning>{t("shell.lastScan", { ago })}{when && ` · ${when}`}</span>;
}
