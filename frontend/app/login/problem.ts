/** Why a sign-in did not work; the form says it in words. */
export type LoginProblem =
  | { kind: "wrong" | "denied" | "unavailable" }
  | { kind: "rate"; seconds: number }
  | { kind: "provider"; name: string };

export function urlProblem(error: string | undefined): LoginProblem | null {
  if (!error) return null;
  return { kind: error === "AccessDenied" ? "denied" : "unavailable" };
}
