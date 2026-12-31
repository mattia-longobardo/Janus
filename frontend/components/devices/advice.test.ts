import { describe, expect, it } from "vitest";

import { adviceList, riskLevel, sortServices } from "@/components/devices/advice";
import type { T } from "@/lib/i18n";
import { translate } from "@/lib/i18n/messages";
import { makeDevice } from "@/lib/test-data";
import type { Device, ServiceItem } from "@/lib/types";

const svc = (port: number, service: string | null, risk: ServiceItem["risk"], muted = false): ServiceItem => ({
  port, proto: "tcp", state: "open", service, version: null, risk, risk_reason: null, muted, first_seen: "2026-10-01T10:00:00Z", last_seen: "2026-10-01T10:00:00Z",
});
const t: T = (key, params) => translate("en", key, params);
const tips = (device: Partial<Device>, services: ServiceItem[]) =>
  adviceList(makeDevice({ last_scan_at: "2026-10-01T10:00:00Z", ...device }), services, { start: "08:00", end: "22:00" }, t).map((tip) => tip.text);

describe("riskLevel", () => {
  it("takes the worst service, without the muted ones", () => {
    expect(riskLevel([])).toBe("none");
    expect(riskLevel([svc(80, "http", "none")])).toBe("low");
    expect(riskLevel([svc(80, "http", "none"), svc(1900, "upnp", "warning")])).toBe("medium");
    expect(riskLevel([svc(1900, "upnp", "warning"), svc(23, "telnet", "high")])).toBe("high");
    expect(riskLevel([svc(23, "telnet", "high", true), svc(80, "http", "none")])).toBe("low");
  });

  it("sorts risky services first", () => {
    expect(sortServices([svc(80, "http", "none"), svc(1900, "upnp", "warning"), svc(23, "telnet", "high")]).map((s) => s.port)).toEqual([23, 1900, 80]);
  });
});

describe("adviceList", () => {
  it("gives one tip per risky service, and counts the muted ones", () => {
    const list = tips({}, [svc(23, "telnet", "high"), svc(21, "ftp", "high"), svc(80, "http", "none"), svc(5900, "vnc", "high", true)]);
    expect(list).toHaveLength(3);
    expect(list[0]).toMatch(/FTP \(21\/tcp\)/);
    expect(list[1]).toMatch(/telnet \(23\/tcp\)/);
    expect(list[2]).toBe("1 accepted risk is muted: no alerts for it.");
  });

  it("asks for a scan only when one can work", () => {
    expect(tips({ last_scan_at: null }, [])[0]).toMatch(/Not scanned yet.*08:00 and 22:00/);
    expect(tips({ last_scan_at: null, last_ip: null }, [])).toEqual([]);
    expect(tips({ last_scan_at: null, access: "blocked" }, [])).toEqual([]);
  });

  it("explains clean, LAN-only and private devices", () => {
    expect(tips({}, [])).toEqual(["No open ports found. Nothing to do."]);
    const list = tips({ access: "lan_only", private_mac: true }, [svc(80, "http", "none")]);
    expect(list[0]).toMatch(/No risky services/);
    expect(list[1]).toMatch(/LAN only is active/);
    expect(list[2]).toMatch(/Private MAC/);
  });
});
