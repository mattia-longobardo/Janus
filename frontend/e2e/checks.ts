import AxeBuilder from "@axe-core/playwright";
import { expect, type Browser, type Page, type TestInfo } from "@playwright/test";

import { overflow, shot, smallTargets, watch } from "./helpers";

export const LANGS = ["en", "it"] as const;
export const THEMES = ["light", "dark"] as const;
export type Look = { lang: (typeof LANGS)[number]; theme: (typeof THEMES)[number] };

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
export const SIGNED_OUT = { cookies: [], origins: [] };

type Options = Look & { storageState: string | typeof SIGNED_OUT; allow?: RegExp[]; ip?: string };

/** Runs `body` on a page of its own in one language and theme; `problems` collects script errors and failed requests. */
export async function withPage(browser: Browser, info: TestInfo, { lang, theme, storageState, allow, ip }: Options, body: (page: Page, problems: string[]) => Promise<void>) {
  const baseURL = info.project.use.baseURL!;
  const context = await browser.newContext({
    ...info.project.use, colorScheme: theme, reducedMotion: "reduce", storageState,
    // Sign-in is limited per client address: a test with its own address never waits for another one.
    extraHTTPHeaders: ip ? { "x-forwarded-for": ip } : undefined,
  });
  try {
    await context.addCookies([{ name: "janus.lang", value: lang, url: baseURL }]);
    const page = await context.newPage();
    await body(page, watch(page, allow));
  } finally {
    await context.close();
  }
}

/** The rules of every page: language, title, no horizontal overflow, targets of 24 px, WCAG 2.2 AA, no script error. */
export async function checkPage(page: Page, info: TestInfo, name: string, { lang, theme }: Look, problems: string[]) {
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
  await expect(page).toHaveTitle(/.+ \| Janus$/);
  await shot(page, info, `${name}-${lang}-${theme}`);
  const o = await overflow(page);
  expect.soft(o.overflowing, `horizontal overflow ${o.scroll}px > ${o.width}px: ${o.offenders.join(", ")}`).toBe(false);
  expect.soft(await smallTargets(page), "targets under 24 px").toEqual([]);
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} (${n.failureSummary?.split("\n")[1]?.trim()})`).join(" | ")}`)).toEqual([]);
  expect(problems).toEqual([]);
}
