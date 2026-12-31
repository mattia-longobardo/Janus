import type { Page } from "@playwright/test";

import { useProvider } from "./mocks";

export interface Route {
  name: string;
  path: string;
  provider?: "pihole" | "unifi";
  signedOut?: boolean;
  phoneOnly?: boolean;
}

/** Every route of the app, with the states that have a layout of their own. `:id` is a device with ports, facts and presence. */
export const ROUTES: Route[] = [
  { name: "overview", path: "/" },
  { name: "overview-flat", path: "/?no3d" },
  { name: "board", path: "/map?view=board", phoneOnly: true },
  { name: "more", path: "/more", phoneOnly: true },
  { name: "map", path: "/map" },
  { name: "devices", path: "/devices" },
  { name: "device", path: "/devices/:id" },
  { name: "device-dns", path: "/devices/:id/dns" },
  { name: "device-events", path: "/devices/:id?tab=events" },
  { name: "pending", path: "/pending" },
  { name: "guests", path: "/guests" },
  { name: "ip-plan", path: "/ip-plan" },
  { name: "ip-plan-range", path: "/ip-plan?g=1" },
  { name: "groups", path: "/groups" },
  { name: "group-editor", path: "/groups?edit=1" },
  { name: "group-new", path: "/groups?edit=new" },
  { name: "group-hours", path: "/groups?edit=1&v=hours", phoneOnly: true },
  { name: "guest-rules", path: "/groups?edit=guests" },
  { name: "pihole", path: "/integrations/pihole/cutover", provider: "pihole" },
  { name: "unifi", path: "/integrations/unifi/clients", provider: "unifi" },
  { name: "notifications", path: "/notifications" },
  { name: "events", path: "/events" },
  { name: "settings", path: "/settings" },
  ...["general", "network", "maintenance", "enforcement", "providers", "channels", "users"].map((s) => ({ name: `settings-${s}`, path: `/settings?s=${s}`, phoneOnly: true })),
  { name: "not-found", path: "/nothing-here" },
  { name: "login", path: "/login", signedOut: true },
  { name: "login-denied", path: "/login?error=AccessDenied", signedOut: true },
];

export async function open(page: Page, route: Route) {
  if (route.provider) await useProvider(page, route.provider);
  let path = route.path;
  if (path.includes(":id")) {
    const devices = (await (await page.request.get("/api/devices")).json()) as { id: string; mac: string | null }[];
    path = path.replace(":id", devices.find((d) => d.mac === "00:00:5E:00:53:10")!.id);
  }
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.locator("#content").waitFor({ state: "attached" });
  await page.waitForFunction(() => !document.querySelector("[aria-busy='true']"));
}
