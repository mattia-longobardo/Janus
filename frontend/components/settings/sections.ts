import type { Key } from "@/lib/i18n";

/** In page order. The id is the #anchor on desktop and ?s= on the phone. */
export const SECTIONS = [
  { id: "general", title: "settings.section.general" },
  { id: "network", title: "settings.section.network" },
  { id: "maintenance", title: "settings.section.maintenance" },
  { id: "enforcement", title: "settings.section.enforcement" },
  { id: "providers", title: "settings.section.providers" },
  { id: "channels", title: "settings.section.channels" },
  { id: "users", title: "settings.section.users" },
] as const satisfies readonly { id: string; title: Key }[];

export type SectionId = (typeof SECTIONS)[number]["id"];

/** Order of saving: a new DHCP provider goes before the DNS role, which can follow it. */
export const SAVE_ORDER = ["general", "network", "maintenance", "providers.dhcp", "providers.dns", "channels", "users"];

export function asSection(value: string | null | undefined): SectionId | null {
  return SECTIONS.find((s) => s.id === value)?.id ?? null;
}

/** Link to a section that works on both layouts. */
export const settingsHref = (id: SectionId) => `/settings?s=${id}#${id}`;
