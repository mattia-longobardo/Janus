// Content-Security-Policy with a per-request nonce, set by proxy.ts on every page.
// Scripts: only Next.js' own (nonce) and what they load ('strict-dynamic'): lazily imported chunks such as the 3D
// board work, inline or CDN scripts do not. Styles: stylesheets of this origin; `style` attributes in HTML are
// refused, so values known at run time go through the CSSOM (lib/vars.ts). Images allow data:/blob: (map PNG
// export); workers blob:. `next dev` alone needs eval and injected <style> tags.

export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export function contentSecurityPolicy(nonce: string, dev = process.env.NODE_ENV === "development"): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    dev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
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
