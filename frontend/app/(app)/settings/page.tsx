import { connection } from "next/server";

import { SettingsPage } from "@/components/settings/settings-page";
import { offeredProviders } from "@/lib/auth/server";

export default async function Page() {
  await connection();
  // Only the names: the same ones the sign-in page shows.
  const unreachable = await offeredProviders().then((o) => o.unreachable, () => []);
  return <SettingsPage unreachable={unreachable} />;
}
