import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { isMobile, overflow, shot, smallTargets, watch } from "../helpers";
import { open, ROUTES } from "../routes";

// Every route, in both languages and both themes, on every viewport: no script error, no failed request, no CSP
// violation, no horizontal overflow, no target under 24 px and no WCAG 2.2 AA violation.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

for (const lang of ["en", "it"] as const) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`${lang} ${theme}`, () => {
      for (const route of ROUTES) {
        test(route.name, async ({ browser, baseURL }, info) => {
          test.skip(Boolean(route.phoneOnly) && !isMobile(info), "phone layout only");
          const context = await browser.newContext({
            ...info.project.use, baseURL, colorScheme: theme, reducedMotion: "reduce",
            storageState: route.signedOut ? { cookies: [], origins: [] } : "e2e/.auth/admin.json",
          });
          try {
            await context.addCookies([{ name: "janus.lang", value: lang, url: baseURL! }]);
            const page = await context.newPage();
            const problems = watch(page, route.name === "not-found" ? [/404/] : []);
            await open(page, route);
            await expect(page.locator("html")).toHaveAttribute("lang", lang);
            await expect(page).toHaveTitle(/.+ \| Janus$/);
            await shot(page, info, `${route.name}-${lang}-${theme}`);
            const o = await overflow(page);
            expect.soft(o.overflowing, `horizontal overflow ${o.scroll}px > ${o.width}px: ${o.offenders.join(", ")}`).toBe(false);
            expect.soft(await smallTargets(page), "targets under 24 px").toEqual([]);
            const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
            expect.soft(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} (${n.failureSummary?.split("\n")[1]?.trim()})`).join(" | ")}`)).toEqual([]);
            expect(problems).toEqual([]);
          } finally {
            await context.close();
          }
        });
      }
    });
  }
}
