import { NextResponse, type NextRequest } from "next/server";

import { getAllowedSession, getHasUsers } from "@/lib/auth/server";
import { decide } from "@/lib/auth/session-guard";
import { contentSecurityPolicy, newNonce } from "@/lib/csp";

export async function proxy(req: NextRequest) {
  const nonce = newNonce();
  const csp = contentSecurityPolicy(nonce);
  const withCsp = (res: NextResponse) => {
    res.headers.set("Content-Security-Policy", csp);
    return res;
  };
  // Next.js reads the nonce from the request's CSP header and puts it on its own scripts; app/layout.tsx reads
  // x-nonce for the theme script. Both overwrite anything the browser sent.
  const forwarded = new Headers(req.headers);
  forwarded.set("x-nonce", nonce);
  forwarded.set("Content-Security-Policy", csp);
  const next = () => withCsp(NextResponse.next({ request: { headers: forwarded } }));

  // The login page needs no session (and must not loop back to itself): only the CSP.
  if (req.nextUrl.pathname === "/login") return next();
  const path = `${req.nextUrl.pathname}${req.nextUrl.search}`;
  const signedIn = Boolean(await getAllowedSession(req.headers));
  let hasUsers: boolean;
  try {
    hasUsers = await getHasUsers();
  } catch (e) {
    if (req.nextUrl.pathname !== "/setup") throw e;
    // Database down: the login page says so, and a form already open gets its answer from the setup action, which
    // checks for users again before it writes.
    return req.method === "POST" ? next() : withCsp(NextResponse.redirect(new URL("/login", req.nextUrl.origin)));
  }
  const result = decide(path, signedIn, hasUsers);
  if (result.kind === "next") return next();
  if (result.kind === "json401") return withCsp(NextResponse.json({ detail: "not signed in" }, { status: 401 }));
  return withCsp(NextResponse.redirect(new URL(result.to, req.nextUrl.origin)));
}

export const config = {
  matcher: ["/((?!api/auth(?:/|$)|api/healthz$|_next/static/|_next/image(?:/|$)|favicon\\.ico$|icon\\.svg$|robots\\.txt$).*)"],
};
