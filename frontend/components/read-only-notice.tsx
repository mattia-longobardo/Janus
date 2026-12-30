import { Notice } from "@/components/ui";

/** Shown on every page to users without the admin role: the API refuses their changes (403). */
export function ReadOnlyNotice() {
  return <Notice>Read-only account: you can look around, but only an admin can change devices, groups or settings.</Notice>;
}
