// Janus sits behind Cloudflare -> cloudflared -> Traefik, so X-Forwarded-For arrives as "client, docker gateway".
// better-auth trusts only single-value headers unless the proxies are listed; without this every client shares
// one rate-limit bucket and anyone can lock everybody out of sign-in (PERS-1090 SEC-03).
// Docker bridge gateways (172.16.0.0/12), the NetBird gateway Traefik trusts and loopback; never the LAN itself.
// Keep in step with scripts/migrate-auth.mjs.
export const DEFAULT_TRUSTED_PROXIES = ["172.16.0.0/12", "10.89.67.1/32", "127.0.0.1/32", "::1/128"];

/** `AUTH_TRUSTED_PROXIES` (comma-separated IPs/CIDRs) or the defaults above. */
export function trustedProxies(value = process.env.AUTH_TRUSTED_PROXIES): string[] {
  const list = (value ?? "").split(",").map((v) => v.trim()).filter(Boolean);
  return list.length ? list : DEFAULT_TRUSTED_PROXIES;
}
