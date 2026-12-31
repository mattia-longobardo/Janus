import type { Key } from "@/lib/i18n/messages";
import type { NavItem } from "@/lib/nav";
import type { State } from "@/lib/status";
import type { Features, ProviderRole } from "@/lib/types";
import { PROVIDER_UI } from "@/providers/registry";

export type ProviderPill = { state: State; key: Key; name?: string };

const ROLES: ProviderRole[] = ["dhcp", "dns"];

/** One line about the network provider for the menu; the caller translates `key` with `name`. */
export function providerPill(features: Features | null, syncMode: "dry-run" | "apply"): ProviderPill {
  const providers = features?.providers;
  if (!providers) return { state: "off", key: "shell.provider.unknown" };
  const { dhcp, dns } = providers;
  if (dns?.down_since) return { state: "down", key: "shell.provider.dnsDown" };
  if (dhcp?.down_since) return { state: "down", key: "shell.provider.down", name: dhcp.label };
  if (!dhcp) return { state: "off", key: "shell.provider.none" };
  return syncMode === "apply"
    ? { state: "ok", key: "shell.provider.active", name: dhcp.label }
    : { state: "wait", key: "shell.provider.dry", name: dhcp.label };
}

// Pages a provider adds to the menu, for the role it actually holds: a provider that only serves DNS next to another
// DHCP provider shows none of its DHCP pages.
export function providerNav(features: Features | null): NavItem[] {
  const items: NavItem[] = [];
  const seen = new Set<string>();
  for (const role of ROLES) {
    const ref = features?.providers?.[role];
    if (!ref) continue;
    for (const page of PROVIDER_UI[ref.kind]?.pages ?? []) {
      if (page.role !== role || (page.capability && !ref.capabilities.includes(page.capability))) continue;
      const href = `/integrations/${ref.kind}/${page.slug}`;
      if (seen.has(href)) continue;
      seen.add(href);
      items.push({ href, label: page.label, icon: page.icon, section: "integrations" });
    }
  }
  return items;
}

export function hasCapability(features: Features | null, role: ProviderRole, capability: string): boolean {
  return Boolean(features?.providers?.[role]?.capabilities.includes(capability));
}

// Without a DHCP provider Janus only records the choice, so every policy stays available. Until features load the
// option stays too: hiding it would reset a group's lan_only default for a moment.
export function lanOnlyAllowed(features: Features | null): boolean {
  const dhcp = features?.providers?.dhcp;
  return !dhcp || Boolean(dhcp.policies?.includes("lan_only"));
}
