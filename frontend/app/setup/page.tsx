import { SetupForm } from "@/app/setup/setup-form";
import { offeredProviders } from "@/lib/auth/server";

export default async function SetupPage() {
  return <SetupForm {...await offeredProviders()} />;
}
