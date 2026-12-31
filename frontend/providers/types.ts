import type { ComponentType } from "react";

import type { UiName } from "@/components/icons";
import type { Key } from "@/lib/i18n/messages";

export type JsonSchemaProperty = {
  type?: string;
  title?: string;
  description?: string;
  enum?: string[];
  default?: unknown;
  format?: string;
  pattern?: string;
  anyOf?: { type?: string; enum?: string[] }[];   // Pydantic writes `X | None` fields this way
};
export type JsonSchema = { properties: Record<string, JsonSchemaProperty>; required?: string[] };

// A page is listed only while its provider holds `role` and, when set, offers `capability` in that role.
export type ProviderPage = { slug: string; label: Key; icon: UiName; Component: ComponentType; role: "dhcp" | "dns"; capability?: string };

export type ProviderUi = {
  kind: string; // == backend folder name
  name: string; // brand, not translated
  pages: ProviderPage[]; // shown at /integrations/<kind>/<slug> and in the menu
  SettingsForm?: ComponentType<ConfigFormProps>; // optional: the generic form covers most providers
};

export type ConfigFormProps = {
  schema: JsonSchema;
  secretFields: string[];
  value: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
  /** Names of the secrets that have a saved value. */
  savedSecrets?: string[];
  /** The address changed: a saved secret must be typed again (this says so). */
  again?: string | false;
};
