import { redirect } from "next/navigation";

import { LoginForm } from "@/app/login/login-form";
import { LoginFrame } from "@/app/login/login-frame";
import { urlProblem, type LoginProblem } from "@/app/login/problem";
import { getHasUsers, offeredProviders, type OfferedProviders } from "@/lib/auth/server";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; error?: string }> }) {
  const { callbackUrl, error } = await searchParams;
  let hasUsers = true;
  let offered: OfferedProviders = { providers: [], unreachable: [] };
  let problem: LoginProblem | null = urlProblem(error);
  try {
    // An unreachable provider is named without a button: the password form always works.
    [hasUsers, offered] = await Promise.all([getHasUsers(), offeredProviders()]);
  } catch (e) {
    console.error("login: the database or the API does not answer", e);
    problem = { kind: "unavailable" };
  }
  if (!hasUsers) redirect("/setup");
  return <LoginFrame><LoginForm {...offered} problem={problem} callbackUrl={callbackUrl} /></LoginFrame>;
}
