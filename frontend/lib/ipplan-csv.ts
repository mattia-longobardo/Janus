import type { Device, Group } from "@/lib/types";

// Names come from devices on the LAN: a value a spreadsheet would run as a formula gets a leading apostrophe
// (OWASP CSV injection, PERS-1090 SEC-06).
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvField(value: string | null | undefined): string {
  const raw = value ?? "";
  const text = FORMULA_START.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function devicesCsv(devices: Device[], groups: Group[]): string {
  const rows = devices
    .filter((d) => d.access !== "pending")
    .map((d) => [d.name, d.mac, d.static_ip, groups.find((g) => g.id === d.group_id)?.name ?? ""].map(csvField).join(","));
  return ["name,mac,static_ip,group", ...rows].join("\n") + "\n";
}

export function downloadCsv(devices: Device[], groups: Group[]): void {
  const url = URL.createObjectURL(new Blob([devicesCsv(devices, groups)], { type: "text/csv" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "janus-ip-plan.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}
