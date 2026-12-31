import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const signIn = vi.hoisted(() => ({ username: vi.fn(), social: vi.fn() }));
vi.mock("@/lib/auth/client", () => ({ authClient: { signIn } }));

import { LoginForm } from "./login-form";
import { urlProblem } from "./problem";

async function submitCredentials(password = "correct horse battery") {
  await userEvent.type(screen.getByLabelText("Username"), "admin");
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("LoginForm", () => {
  it("always offers username and password even with no providers", async () => {
    signIn.username.mockResolvedValue({ error: null });
    render(<LoginForm providers={[]} />);
    await submitCredentials();
    expect(signIn.username).toHaveBeenCalledWith(expect.objectContaining({ username: "admin", password: "correct horse battery" }), expect.anything());
    expect(screen.queryByRole("button", { name: /Sign in with/ })).toBeNull();
  });

  it("renders one button per configured OIDC provider", async () => {
    signIn.social.mockResolvedValue({ error: null });
    render(<LoginForm providers={[{ id: "authentik", name: "Authentik" }, { id: "kc", name: "Keycloak" }]} callbackUrl="/groups" />);
    expect(screen.getByRole("button", { name: "Sign in with Authentik" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Sign in with Keycloak" }));
    expect(signIn.social).toHaveBeenCalledWith({ provider: "kc", callbackURL: "/groups" });
  });

  it("sanitizes an unsafe callback URL", async () => {
    signIn.social.mockResolvedValue({ error: null });
    render(<LoginForm providers={[{ id: "kc", name: "Keycloak" }]} callbackUrl="//evil.example" />);
    await userEvent.click(screen.getByRole("button", { name: "Sign in with Keycloak" }));
    expect(signIn.social).toHaveBeenCalledWith({ provider: "kc", callbackURL: "/" });
  });

  it("shows a readable message on wrong credentials", async () => {
    signIn.username.mockResolvedValueOnce({ error: { status: 401, message: "Invalid username or password" } });
    render(<LoginForm providers={[]} />);
    await submitCredentials("nope");
    expect((await screen.findByRole("alert")).textContent).toContain("Wrong username or password");
  });

  it("shows a readable message when a provider is unavailable", async () => {
    signIn.social.mockResolvedValueOnce({ error: { code: "PROVIDER_NOT_FOUND", message: "Provider not found" } });
    render(<LoginForm providers={[{ id: "kc", name: "Keycloak" }]} />);
    await userEvent.click(screen.getByRole("button", { name: "Sign in with Keycloak" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Keycloak does not answer");
  });

  it("shows the error passed in from the URL", () => {
    render(<LoginForm providers={[]} problem={urlProblem("AccessDenied")} />);
    expect(screen.getByRole("alert").textContent).toContain("not allowed");
  });

  it("says how long to wait after too many attempts", async () => {
    signIn.username.mockImplementationOnce(async (_body, { onError }) => {
      onError({ response: new Response(null, { headers: { "X-Retry-After": "7" } }) });
      return { error: { status: 429 } };
    });
    render(<LoginForm providers={[]} />);
    await submitCredentials();
    expect((await screen.findByRole("alert")).textContent).toContain("Wait 7 seconds");
  });

  it("names a provider that does not answer instead of showing its button", () => {
    render(<LoginForm providers={[]} unreachable={["Keycloak"]} />);
    expect(screen.getByText("Keycloak does not answer")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Sign in with/ })).toBeNull();
  });
});
