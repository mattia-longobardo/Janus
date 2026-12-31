import type { Page } from "@playwright/test";

// Answers of a network provider, for the pages that need one: the throwaway instance has none, and the tests never
// contact a real Pi-hole or UniFi.
const DOWN = { down_since: null };
const FEATURES = {
  pihole: {
    providers: {
      dhcp: { ...DOWN, kind: "pihole", label: "Pi-hole", capabilities: ["reservations", "quarantine", "dhcp_server"], policies: ["full", "lan_only", "guest", "guest_lan_only", "blocked"] },
      dns: { ...DOWN, kind: "pihole", label: "Pi-hole", capabilities: ["dns_query_log", "dns_probe"], shared: true },
    },
    hours: { groups: true, guests: true, lease_s: 86_400, dry_run: false },
  },
  unifi: {
    providers: { dhcp: { ...DOWN, kind: "unifi", label: "UniFi", capabilities: ["reservations", "client_inventory"], policies: ["full", "blocked"] }, dns: null },
    hours: { groups: false, guests: false, lease_s: null, dry_run: false },
  },
};
const client = (n: number, over: object) => ({ mac: `02:00:5E:00:53:F${n}`, name: `Client ${n}`, ip: `192.168.1.9${n}`, online: true, uplink: "AP_LIVING", ssid: "Home", signal: -50 - n * 8, uptime_s: n * 40_000, device_id: null, ...over });
const ANSWERS = {
  pihole: {
    "providers/pihole/preflight": {
      ready: false,
      checks: [
        { name: "pihole_reachable", ok: true, detail: "Pi-hole API answers at http://192.168.1.5", blocking: true },
        { name: "no_duplicates", ok: true, detail: "no duplicate reservations", blocking: true },
        { name: "guest_rules", ok: null, detail: "the cutover will write the guest range: dhcp-range=tag:guest,192.168.1.235,192.168.1.239,24h", blocking: false },
        { name: "backup", ok: false, detail: "latest backup 2026-12-29 07:10 UTC is older than 24 h: run `janus backup`", blocking: true },
      ],
      plan: { to_add: 2, to_remove: 0, unmanaged: 1 },
    },
  },
  unifi: { "providers/unifi/clients": [client(1, {}), client(2, { uplink: "Hall switch port 4", ssid: null, signal: null }), client(3, { online: false, uplink: null, ssid: null, signal: null, uptime_s: null })] },
};

export async function useProvider(page: Page, kind: "pihole" | "unifi") {
  await page.route("**/api/features", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ json: { ...(await response.json()), ...FEATURES[kind] } });
  });
  for (const [path, json] of Object.entries(ANSWERS[kind])) await page.route(`**/api/${path}`, (route) => route.fulfill({ json }));
}
