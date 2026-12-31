import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

const { offeredProviders, social } = vi.hoisted(() => ({ offeredProviders: vi.fn(), social: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/auth/server", () => ({ offeredProviders }));
vi.mock("@/lib/auth/client", () => ({ authClient: { signIn: { social, username: vi.fn() } } }));
vi.mock("@/app/setup/actions", () => ({ createFirstAdmin: vi.fn() }));

import SetupPage from "./page";

const provider = { id: "authentik", name: "Authentik" };

beforeEach(() => vi.clearAllMocks());

it("offers the configured OIDC providers next to the local-admin form", async () => {
  offeredProviders.mockResolvedValue({ providers: [provider], unreachable: [] });
  social.mockResolvedValue({ error: null });
  render(await SetupPage());
  expect(screen.getByRole("button", { name: "Create administrator" })).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Sign in with Authentik" }));
  expect(social).toHaveBeenCalledWith({ provider: "authentik", callbackURL: "/" });
});

it("shows only the local-admin form without providers", async () => {
  offeredProviders.mockResolvedValue({ providers: [], unreachable: [] });
  render(await SetupPage());
  expect(screen.getByRole("button", { name: "Create administrator" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Sign in with/ })).toBeNull();
});

it("reports a provider that stopped answering after the page loaded", async () => {
  offeredProviders.mockResolvedValue({ providers: [provider], unreachable: [] });
  social.mockResolvedValue({ error: { code: "PROVIDER_NOT_FOUND", message: "x" } });
  render(await SetupPage());
  await userEvent.click(screen.getByRole("button", { name: "Sign in with Authentik" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Authentik does not answer");
});
