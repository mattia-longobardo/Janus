import { expect, test, type Page } from "@playwright/test";

import { checkPage, LANGS, SIGNED_OUT, THEMES, withPage, type Look } from "../checks";
import { fault } from "../faults";
import { auth } from "../../lib/i18n/messages/auth";

// /setup exists only while Janus has no users, so these tests have an instance of their own (E2E_FIRST_RUN=1) and
// never create one. The server error is real: the database is cut while the form is open.
const PORT = process.env.E2E_FAULTS_PORT ?? "19010";
const PASSWORD = "correct-horse-battery";

async function submit(page: Page, { lang }: Look, confirm: string) {
  await page.getByLabel(auth["auth.username"][lang]).fill("first.admin");
  await page.locator("input[name=password]").fill(PASSWORD);
  await page.locator("input[name=confirm]").fill(confirm);
  await page.getByRole("button", { name: auth["auth.createAdmin"][lang] }).click();
}

const STATES: { name: string; allow?: RegExp[]; reach: (page: Page, look: Look) => Promise<void> }[] = [
  { name: "normal", reach: async (page, { lang }) => { await expect(page.getByRole("heading", { level: 1 })).toHaveText(auth["auth.setupTitle"][lang]); } },
  {
    name: "different-passwords",
    reach: async (page, look) => {
      await submit(page, look, "correct-horse-batteries");
      await expect(page.getByText(auth["auth.repeatDifferent"][look.lang])).toBeVisible();
      await expect(page.locator("input[name=confirm]")).toBeFocused();
    },
  },
  {
    name: "server-error",
    reach: async (page, look) => {
      await fault("db", "off", PORT);
      await submit(page, look, PASSWORD);
      await expect(page.locator("#content [role=alert]")).toContainText(auth["auth.serverTitle"][look.lang]);
      // What was typed stays, to try again.
      await expect(page.locator("input[name=username]")).toHaveValue("first.admin");
    },
  },
];

test.afterEach(() => fault("db", "on", PORT));

for (const lang of LANGS) {
  for (const theme of THEMES) {
    for (const state of STATES) {
      test(`${lang} ${theme} ${state.name}`, async ({ browser }, info) => {
        await withPage(browser, info, { lang, theme, storageState: SIGNED_OUT, allow: state.allow }, async (page, problems) => {
          await page.goto("/setup");
          await page.waitForLoadState("networkidle");
          await state.reach(page, { lang, theme });
          await checkPage(page, info, `setup-${state.name}`, { lang, theme }, problems);
        });
      });
    }
  }
}

test("without users every page leads to /setup", async ({ page }) => {
  for (const path of ["/", "/devices", "/login"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/setup$/);
  }
});

test("with the database down /setup leads to the sign-in page, which says so", async ({ page }) => {
  await fault("db", "off", PORT);
  await page.goto("/setup");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator("#content [role=alert]")).toContainText(auth["auth.unavailableTitle"].en);
});
