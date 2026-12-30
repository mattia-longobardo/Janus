export const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

/** Who is calling, taken from the server-side session: never from a header the browser sent. */
export type Caller = { id: string; role: string | null | undefined };

export function backendHeaders(incoming?: Headers, caller?: Caller): Headers {
  // A fresh set: nothing the browser sent reaches FastAPI except the two content headers below,
  // so a client-supplied x-janus-role or x-janus-user-id is always dropped.
  const headers = new Headers();
  headers.set("x-janus-internal-token", process.env.JANUS_INTERNAL_TOKEN ?? "");
  for (const name of ["content-type", "accept"]) {
    const value = incoming?.get(name);
    if (value) headers.set(name, value);
  }
  if (caller) {
    headers.set("x-janus-user-id", caller.id);
    headers.set("x-janus-role", caller.role ?? "user");
  }
  return headers;
}
