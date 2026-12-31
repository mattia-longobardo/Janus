import type { ProviderUi } from "@/providers/types";

import { ClientsPage } from "./clients-page";

export const unifi: ProviderUi = {
  kind: "unifi",
  name: "UniFi",
  pages: [{ slug: "clients", label: "shell.unifiClients", icon: "wifi", Component: ClientsPage, role: "dhcp", capability: "client_inventory" }],
};
