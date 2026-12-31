import type { ProviderUi } from "@/providers/types";

import { CutoverPage } from "./cutover-page";

export const pihole: ProviderUi = {
  kind: "pihole",
  name: "Pi-hole",
  pages: [{ slug: "cutover", label: "shell.piholeDhcp", icon: "dhcp", Component: CutoverPage, role: "dhcp", capability: "dhcp_server" }],
};
