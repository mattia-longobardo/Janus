import type { JsonSchema } from "@/providers/types";

export type Access = "authorized" | "lan_only" | "pending" | "blocked" | "guest";

/** `message` is the English sentence; `params` is what it is made of, for the translated one (lib/issues.ts). */
export interface Issue {
  kind: string;
  severity: "critical" | "warning";
  message: string;
  params?: Record<string, string>;
}

/** One slot of access hours: days with 0 = Monday, "HH:MM"; `to` before `from` ends the day after. */
export interface Slot {
  days: number[];
  from: string;
  to: string;
}
/** null: always on. */
export type Schedule = Slot[] | null;

/** What the access hours do now to a device, a group or the guests (backend HoursView). */
export interface Hours {
  state: "on" | "out" | "applying" | "unsupported" | "dry_run";
  in_hours: boolean;
  changes_at: string | null;
  applies_by: string | null;
  /** The suspension is on the DHCP provider now: in dry-run it stays there until Janus writes again. */
  written: boolean;
}

export interface Device {
  id: string;
  mac: string | null;
  name: string;
  hostname: string;
  group_id: number | null;
  static_ip: string | null;
  access: Access;
  vendor: string | null;
  private_mac: boolean;
  online: boolean;
  last_ip: string | null;
  dhcp_hostname: string | null;
  first_seen: string | null;
  last_seen: string | null;
  last_scan_at: string | null;
  issues: Issue[];
  health: "ok" | "warning" | "critical";
  hours?: Hours | null;
}

export interface Group {
  id: number;
  name: string;
  color: string;
  icon: string;
  range_start: string;
  range_end: string;
  default_access: Access;
  offline_alert_hours: number | null;
  device_count: number;
  scan_enabled: boolean;
  scan_interval_hours: number;
  access_hours?: Schedule;
  hours?: Hours | null;
}

export interface EventItem {
  id: number;
  ts: string;
  type: string;
  mac: string | null;
  payload: Record<string, unknown>;
}

export interface FactValue {
  value: string;
  source: string;
  confidence: number;
  observed_at: string;
}

export interface Facts {
  summary: Record<string, FactValue>;
  facts: (FactValue & { field: string })[];
}

export interface ServiceItem {
  port: number;
  proto: string;
  state: string;
  service: string | null;
  version: string | null;
  risk: "none" | "warning" | "high";
  risk_reason: string | null;
  muted: boolean;
  first_seen: string;
  last_seen: string;
}

export interface DnsActivity {
  total: number;
  sampled: number;
  truncated: boolean;
  blocked: number;
  domains: { domain: string; count: number; blocked: boolean }[];
}

export interface NotifySettings {
  enabled: boolean;
  quiet_start: string | null;
  quiet_end: string | null;
  email_enabled: boolean;
  email_recipient: string;
  gotify_enabled: boolean;
}

/** Last delivery result of one channel (`GET /api/notifications` → `delivery`). */
export interface ChannelDelivery {
  last_success_at: string | null;
  last_failure_at: string | null;
  last_error: string | null;
}

/** `GET /api/devices/{id}/presence?hours=`: periods the device was seen, rebuilt from its sightings. */
export interface Presence {
  start: string;
  end: string;
  periods: { start: string; end: string }[];
}

export interface Rule {
  event_type: string;
  label: string;
  email: boolean;
  gotify: boolean;
  priority: number;
  default_priority: number;
}

export interface MaintenanceWindow {
  id: number;
  name: string;
  start_time: string;
  duration_min: number;
  days: number;
  enabled: boolean;
  mute_alerts: boolean;
  pause_isolation: boolean;
}

export type NetworkField =
  | "subnet"
  | "gateway"
  | "quarantine_start"
  | "quarantine_end"
  | "guest_start"
  | "guest_end"
  | "sentinel_interface"
  | "sweep_interval_s"
  | "scan_window_start"
  | "scan_window_end";

export interface AppSettings {
  timezone: string;
  time_format: "24h" | "12h";
  /** Language of email and Gotify messages; the web app's own language is per browser. */
  language?: "en" | "it";
  sync_mode: "dry-run" | "apply";
  network: {
    subnet: string;
    gateway: string;
    quarantine_start: string;
    quarantine_end: string;
    guest_start: string;
    guest_end: string;
    sentinel_interface: string;
    sweep_interval_s: number;
  };
  scan_window: { start: string; end: string };
  source?: Partial<Record<NetworkField, "env" | "custom">>;
  status: {
    dhcp_down_since: string | null;
    dns_down_since: string | null;
    sentinel_down_since: string | null;
    last_sweep_at: string | null;
    maintenance_active: boolean;
  };
  channels: { gotify_url: string; email_sender: string };
}

export interface MapLink {
  id: number;
  source_id: string;
  target_id: string;
  kind: "wired" | "wifi";
  label: string | null;
}

export interface MapData {
  layout_version: number;
  positions: { device_id: string; x: number; y: number }[];
  links: MapLink[];
}

export interface Approval {
  device: Device;
  enforcement: string;
}

export interface ProviderRef {
  kind: string;
  label: string;
  capabilities: string[];   // already filtered to the role this ref holds
  policies?: string[];      // DHCP role only
  shared?: boolean;         // DNS served by the same connection as DHCP
  down_since: string | null;
}

export interface ProvidersFeature {
  dhcp: ProviderRef | null;
  dns: ProviderRef | null;
}

export interface Features {
  notify?: { email: boolean; gotify: boolean };
  providers?: ProvidersFeature;
  guests?: { enabled: boolean; pool: boolean; pool_error?: string | null; color?: string; icon?: string };
  hours?: HoursFeature;
}

/** Can the DHCP provider apply access hours; `lease_s` is null when unknown. */
export interface HoursFeature {
  groups: boolean;
  guests: boolean;
  lease_s: number | null;
  dry_run: boolean;
}

export type ProviderRole = "dhcp" | "dns";

export interface ProviderKind {
  kind: string;
  label: string;
  description: string;
  docs_url: string;
  roles: string[];
  capabilities: string[];
  policies: string[];
  schema: JsonSchema;
  secret_fields: string[];
}

export interface ProviderRoleView {
  kind: string;
  label: string;
  source: "env" | "custom";
  shared?: boolean;
  config: Record<string, unknown>;   // secrets come back as booleans (set or not)
  schema?: JsonSchema;
  secret_fields?: string[];
}

export interface ProvidersList {
  available: ProviderKind[];
  roles: Record<ProviderRole, ProviderRoleView | null>;
}

// --- A ---
export type ChannelState<V> = { values: V; source: Record<keyof V, "env" | "custom">; ready: boolean };
export type GotifyValues = { url: string; token: boolean };
export type EmailValues = {
  host: string;
  port: number;
  security: "ssl" | "starttls" | "none";
  user: string;
  password: boolean;
  sender: string;
};
export type ChannelsView = { gotify: ChannelState<GotifyValues>; email: ChannelState<EmailValues> };

// --- B ---
export type AuthProvider = {
  id: string;
  name: string;
  discovery_url: string;
  client_id: string;
  client_secret: boolean;
  scopes: string;
  enabled: boolean;
  source: "env" | "custom";
};
export type AuthSettings = { allowed_emails: string; allowed_emails_source: "env" | "custom"; providers: AuthProvider[] };

// --- E ---
export type Guest = Device & {
  guest_since: string;
  guest_expires_at: string | null;
  effective_expires_at: string | null;
  expiry_source: "device" | "global" | "inactive" | null;
};
export type ExpiryInput =
  | { expires_in_hours: number }
  | { expires_on: string }
  | { expires_at: string }
  | { clear_expiry: true }
  | Record<string, never>;
export type GuestRules = { auto_remove_hours: number | null; inactive_remove_hours: number | null };
// GET/PUT /guests/settings: the removal rules plus the guests' look.
export type GuestSettings = GuestRules & { color: string; icon: string; access_hours?: Schedule; hours?: Hours | null };

/** GET /api/counts: the sidebar counters. */
export interface Counts {
  devices: number; // approved, LAN-only and blocked
  pending: number;
  guests: number;
}
