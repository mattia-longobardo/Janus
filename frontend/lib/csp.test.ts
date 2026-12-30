import { describe, expect, it } from "vitest";

import { contentSecurityPolicy, newNonce } from "@/lib/csp";

describe("contentSecurityPolicy", () => {
  it("allows scripts only by nonce, never eval or other origins in production", () => {
    const csp = contentSecurityPolicy("abc", false);
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/https?:/);
    for (const d of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'", "connect-src 'self'",
      "img-src 'self' data: blob:", "worker-src 'self' blob:", "form-action 'self'", "font-src 'self'"]) expect(csp).toContain(d);
  });

  it("adds unsafe-eval for next dev only", () => {
    expect(contentSecurityPolicy("abc", true)).toContain("'unsafe-eval'");
  });

  it("makes a fresh base64 nonce every time", () => {
    const a = newNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(newNonce()).not.toBe(a);
  });
});
