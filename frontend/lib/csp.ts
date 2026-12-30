// Content-Security-Policy with a per-request nonce (PERS-1090 SEC-09), set by proxy.ts on every page.
// Scripts: only Next.js' own (nonce) and what they load ('strict-dynamic'): lazily imported chunks such as the
// map's three.js work, inline or CDN scripts do not. Styles allow inline style attributes (React, @xyflow).
// Images allow data:/blob: (html-to-image map export); workers blob:. No 'unsafe-eval' outside `next dev`.

export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export function contentSecurityPolicy(nonce: string, dev = process.env.NODE_ENV === "development"): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    // 'self', not 'none': html-to-image (map PNG export) resolves stylesheet URLs through a same-origin <base>.
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
