import { getIPFromHeader } from "@better-auth/core/utils/ip";
import { describe, expect, it } from "vitest";

import { DEFAULT_TRUSTED_PROXIES, trustedProxies } from "@/lib/auth/ip";

describe("trustedProxies", () => {
  it("reads AUTH_TRUSTED_PROXIES or falls back to the defaults", () => {
    expect(trustedProxies(undefined)).toEqual(DEFAULT_TRUSTED_PROXIES);
    expect(trustedProxies("")).toEqual(DEFAULT_TRUSTED_PROXIES);   // what compose passes when it is unset
    expect(trustedProxies(" 10.0.0.1 , 10.1.0.0/16 ")).toEqual(["10.0.0.1", "10.1.0.0/16"]);
  });

  // Evidence with better-auth's own resolver (1.7.16): the Traefik chain yields the real client.
  it("lets better-auth resolve the client behind cloudflared and Traefik", () => {
    const options = { trustedProxies: trustedProxies(undefined) };
    expect(getIPFromHeader("203.0.113.7, 172.18.0.1", options)).toBe("203.0.113.7");
    expect(getIPFromHeader("203.0.113.7, 10.89.67.1", options)).toBe("203.0.113.7");
    expect(getIPFromHeader("198.51.100.4", options)).toBe("198.51.100.4");
    // Without the list (the old setup) a chain gives no IP: one shared bucket for everybody.
    expect(getIPFromHeader("203.0.113.7, 172.18.0.1", {})).toBeNull();
  });

  it("never trusts a spoofed leftmost value", () => {
    expect(getIPFromHeader("192.0.2.66, 203.0.113.7, 172.18.0.1", { trustedProxies: DEFAULT_TRUSTED_PROXIES })).toBe("203.0.113.7");
  });
});

describe("docker-compose.yml", () => {
  it("passes AUTH_TRUSTED_PROXIES to the container", async () => {
    const { readFileSync } = await import("node:fs");
    const compose = readFileSync(`${process.cwd()}/../docker-compose.yml`, "utf8");
    expect(compose).toContain("- AUTH_TRUSTED_PROXIES=${AUTH_TRUSTED_PROXIES:-}");
  });
});

describe("scripts/migrate-auth.mjs", () => {
  it("uses the same default trusted proxies", async () => {
    const { readFileSync } = await import("node:fs");
    const script = readFileSync(`${process.cwd()}/scripts/migrate-auth.mjs`, "utf8");
    expect(script).toContain(`const DEFAULT_TRUSTED_PROXIES = ${JSON.stringify(DEFAULT_TRUSTED_PROXIES).replace(/,/g, ", ")};`);
  });
});
