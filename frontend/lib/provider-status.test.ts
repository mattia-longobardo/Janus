import { describe, expect, it } from "vitest";

import { lanOnlyAllowed, providerNav, providerPill } from "@/lib/provider-status";

const ref = (over = {}) => ({ kind: "pihole", label: "Pi-hole", capabilities: [], policies: [], down_since: null, ...over });

describe("providerPill", () => {
  it("names the configured provider", () => {
    expect(providerPill({ providers: { dhcp: ref(), dns: ref() } }, "apply")).toEqual({ state: "ok", key: "shell.provider.active", name: "Pi-hole" });
    expect(providerPill({ providers: { dhcp: ref({ kind: "unifi", label: "UniFi" }), dns: null } }, "dry-run")).toEqual({ state: "wait", key: "shell.provider.dry", name: "UniFi" });
  });
  it("reports outages first", () => {
    expect(providerPill({ providers: { dhcp: ref({ down_since: "x" }), dns: ref() } }, "apply")).toEqual({ state: "down", key: "shell.provider.down", name: "Pi-hole" });
    expect(providerPill({ providers: { dhcp: ref(), dns: ref({ down_since: "x" }) } }, "apply").key).toBe("shell.provider.dnsDown");
  });
  it("says when nothing is configured", () => {
    expect(providerPill({ providers: { dhcp: null, dns: null } }, "dry-run").key).toBe("shell.provider.none");
  });
});

describe("providerNav", () => {
  it("shows Pi-hole DHCP pages only when Pi-hole holds the DHCP role", () => {
    const pihole = (role: "dhcp" | "dns") => ref({ capabilities: role === "dhcp" ? ["reservations", "dhcp_server", "quarantine"] : ["dns_query_log", "dns_probe"] });
    expect(providerNav({ providers: { dhcp: pihole("dhcp"), dns: { ...pihole("dns"), shared: true } } }).map((i) => i.href)).toEqual(["/integrations/pihole/cutover"]);
    expect(providerNav({ providers: { dhcp: ref({ kind: "unifi", label: "UniFi", capabilities: ["reservations"] }), dns: pihole("dns") } })
      .some((i) => i.href === "/integrations/pihole/cutover")).toBe(false);
  });
  it("shows nothing until features load or for providers without pages", () => {
    expect(providerNav(null)).toEqual([]);
    expect(providerNav({ providers: { dhcp: ref({ kind: "acme", capabilities: ["dhcp_server"] }), dns: null } })).toEqual([]);
  });
});

describe("feature gates", () => {
  it("offers LAN only when the DHCP provider supports it or when there is none", () => {
    expect(lanOnlyAllowed({ providers: { dhcp: ref({ policies: ["full", "lan_only"] }), dns: null } })).toBe(true);
    expect(lanOnlyAllowed({ providers: { dhcp: ref({ kind: "unifi", label: "UniFi", policies: ["full"] }), dns: null } })).toBe(false);
    expect(lanOnlyAllowed({ providers: { dhcp: null, dns: null } })).toBe(true);
  });
});
