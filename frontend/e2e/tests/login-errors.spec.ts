import { expect, test, type Page } from "@playwright/test";

import { checkPage, LANGS, SIGNED_OUT, THEMES, withPage, type Look } from "../checks";
import { fault } from "../faults";
import { ADMIN } from "../global-setup";
import { auth } from "../../lib/i18n/messages/auth";

// The errors of the sign-in page (F27), each one caused for real: nothing here is a faked answer.
const WRONG = { username: ADMIN.username, password: "wrong-password-123" };

async function signIn(page: Page, { lang }: Look) {
  await page.getByLabel(auth["auth.username"][lang]).fill(WRONG.username);
  await page.locator("input[name=password]").fill(WRONG.password);
  await page.getByRole("button", { name: auth["auth.signIn"][lang], exact: true }).click();
}

const STATES: { name: string; title: (look: Look) => string; allow: RegExp[]; cause: (page: Page, look: Look) => Promise<void> }[] = [
  { name: "wrong", title: ({ lang }) => auth["auth.wrongTitle"][lang], allow: [/sign-in\/username/, /401/], cause: signIn },
  {
    name: "rate", title: ({ lang }) => auth["auth.rateTitle"][lang], allow: [/sign-in\/username/, /429/],
    cause: async (page, look) => {
      const origin = new URL(page.url()).origin;
      for (let i = 0; i < 3; i++) await page.request.post("/api/auth/sign-in/username", { data: WRONG, headers: { origin } });
      await signIn(page, look);
    },
  },
  {
    name: "provider-down", title: ({ lang }) => auth["auth.providerDown"][lang].replace("{name}", "Test IdP"), allow: [/sign-in\/social/, /503/],
    cause: async (page, { lang }) => {
      await fault("idp", "off");
      await page.getByRole("button", { name: auth["auth.signInWith"][lang].replace("{name}", "Test IdP") }).click();
    },
  },
  {
    name: "database-down", title: ({ lang }) => auth["auth.unavailableTitle"][lang], allow: [/sign-in\/username/, /500/],
    cause: async (page, look) => { await fault("db", "off"); await signIn(page, look); },
  },
];

test.afterEach(async () => { await fault("db", "on"); await fault("idp", "on"); });

let client = 0;
for (const lang of LANGS) {
  for (const theme of THEMES) {
    for (const state of STATES) {
      const n = ++client;
      test(`${lang} ${theme} ${state.name}`, async ({ browser }, info) => {
        const ip = `198.18.${info.config.projects.findIndex((p) => p.name === info.project.name)}.${n}`;
        await withPage(browser, info, { lang, theme, storageState: SIGNED_OUT, allow: state.allow, ip }, async (page, problems) => {
          await page.goto("/login");
          await page.waitForLoadState("networkidle");
          await state.cause(page, { lang, theme });
          await expect(page.locator("#content [role=alert]")).toContainText(state.title({ lang, theme }));
          await checkPage(page, info, `login-${state.name}`, { lang, theme }, problems);
          await expect(page.locator("#content [role=alert]")).toBeVisible();
        });
      });
    }
  }
}

test("the sign-in page says that the database is down when it opens", async ({ page }) => {
  test.setTimeout(45_000);
  await page.context().clearCookies();
  await fault("db", "off");
  // The server remembers for 10 s that users exist.
  await expect(async () => {
    await page.goto("/login");
    await expect(page.locator("#content [role=alert]")).toContainText(auth["auth.unavailableTitle"].en, { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
});
