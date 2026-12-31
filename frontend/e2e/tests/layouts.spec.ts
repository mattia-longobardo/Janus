import { test } from "@playwright/test";

import { checkPage, LANGS, SIGNED_OUT, THEMES, withPage } from "../checks";
import { isMobile } from "../helpers";
import { open, ROUTES } from "../routes";

// Every route, in both languages and both themes, on every viewport: the rules are in checks.ts. The states of /setup
// and of a failed sign-in are in first-run/setup.spec.ts and login-errors.spec.ts.
for (const lang of LANGS) {
  for (const theme of THEMES) {
    test.describe(`${lang} ${theme}`, () => {
      for (const route of ROUTES) {
        test(route.name, async ({ browser }, info) => {
          test.skip(Boolean(route.phoneOnly) && !isMobile(info), "phone layout only");
          const storageState = route.signedOut ? SIGNED_OUT : "e2e/.auth/admin.json";
          await withPage(browser, info, { lang, theme, storageState, allow: route.name === "not-found" ? [/404/] : [] }, async (page, problems) => {
            await open(page, route);
            await checkPage(page, info, route.name, { lang, theme }, problems);
          });
        });
      }
    });
  }
}
