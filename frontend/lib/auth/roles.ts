/** better-auth stores roles as a comma-separated list ("admin", "user", "admin,user"); FastAPI reads them the same way. */
export function isAdmin(role: string | null | undefined): boolean {
  return (role ?? "").split(",").some((part) => part.trim() === "admin");
}
