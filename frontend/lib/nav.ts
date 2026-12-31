import type { UiName } from "@/components/icons";
import type { Key } from "@/lib/i18n/messages";
import type { Features } from "@/lib/types";

export type NavItem = {
  href: string;
  label: Key;
  icon: UiName;
  section: "main" | "addresses" | "integrations" | "system";
  count?: "all" | "pending" | "guests";
  requires?: (f: Features) => boolean;
};

export const NAV: NavItem[] = [
  { href: "/", label: "shell.overview", icon: "overview", section: "main" },
  { href: "/map", label: "shell.map", icon: "map", section: "main" },
  { href: "/devices", label: "shell.devices", icon: "devices", section: "main", count: "all" },
  { href: "/pending", label: "shell.pending", icon: "pending", section: "main", count: "pending" },
  { href: "/guests", label: "shell.guests", icon: "guests", section: "main", count: "guests", requires: (f) => Boolean(f.guests?.enabled) },
  { href: "/ip-plan", label: "shell.ipplan", icon: "ipplan", section: "addresses" },
  { href: "/groups", label: "shell.groups", icon: "groups", section: "addresses" },
  { href: "/notifications", label: "shell.notifications", icon: "bell", section: "system", requires: (f) => Boolean(f.notify?.email || f.notify?.gotify) },
  { href: "/events", label: "shell.events", icon: "log", section: "system" },
  { href: "/settings", label: "shell.settings", icon: "settings", section: "system" },
];

export const SECTIONS: { id: NavItem["section"]; label: Key | null }[] = [
  { id: "main", label: null },
  { id: "addresses", label: "shell.secAddresses" },
  { id: "integrations", label: "shell.secIntegrations" },
  { id: "system", label: "shell.secSystem" },
];

/** Phone: the first four are tabs, everything else is under "More". */
export const TABS = ["/", "/devices", "/pending", "/map"] as const;

// Gated items stay hidden until the features response arrives, so the menu never flashes entries that then disappear.
export function visibleNav(features: Features | null, extra: NavItem[] = []): NavItem[] {
  const at = NAV.findIndex((i) => i.section === "system");
  const items = [...NAV.slice(0, at), ...extra, ...NAV.slice(at)];
  return items.filter((i) => !i.requires || (features !== null && i.requires(features)));
}

export function isActive(href: string, pathname: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
