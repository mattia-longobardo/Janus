import { expect, type Page, type TestInfo } from "@playwright/test";

/** Collects console errors, page errors and failed or 5xx responses while a test runs. */
export function watch(page: Page, allow: RegExp[] = []) {
  const problems: string[] = [];
  const ok = (text: string) => allow.some((re) => re.test(text));
  page.on("console", (m) => { if (m.type() === "error" && !ok(m.text())) problems.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => { if (!ok(e.message)) problems.push(`pageerror: ${e.message}`); });
  page.on("requestfailed", (r) => {
    const why = r.failure()?.errorText ?? "";
    if (!/ERR_ABORTED/.test(why) && !ok(r.url())) problems.push(`requestfailed: ${r.url()} ${why}`);
  });
  page.on("response", (r) => { if (r.status() >= 500 && !ok(r.url())) problems.push(`http ${r.status()}: ${r.url()}`); });
  return problems;
}

/** Horizontal overflow of the page and the elements that stick out of the viewport. */
export async function overflow(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const scroll = document.scrollingElement?.scrollWidth ?? 0;
    const offenders: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.right <= width + 1) continue;
      // Content inside a horizontally scrollable container is fine.
      let p = el.parentElement, scrollable = false;
      while (p) { const s = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && p.clientWidth < p.scrollWidth + 1) { scrollable = true; break; } p = p.parentElement; }
      if (!scrollable) offenders.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.split(" ").slice(0, 3).join(".") : ""} right=${Math.round(r.right)}`);
      if (offenders.length >= 5) break;
    }
    return { width, scroll, overflowing: scroll > width + 1, offenders };
  });
}

/**
 * Touch targets smaller than 24x24 CSS px (WCAG 2.2 2.5.8 minimum) among visible interactive elements.
 * A control inside a <label> is measured by its label, the area that activates it. Visually hidden elements
 * (`sr-only`, such as the skip link before it gets focus) are not targets. A link inside a sentence is exempt, as in
 * the success criterion.
 */
export async function smallTargets(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("a,button,input,select,textarea,[role=button]"))) {
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.clipPath.startsWith("inset(50%") || style.clip === "rect(0px, 0px, 0px, 0px)") continue;
      const label = el.matches("input,select,textarea") ? el.closest("label") : null;
      const r = (label ?? el).getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const sentence = el.matches("a") && style.display === "inline" && (el.parentElement?.textContent ?? "").trim() !== (el.textContent ?? "").trim();
      if (sentence) continue;
      if (r.width < 24 || r.height < 24) out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  });
}

export async function shot(page: Page, info: TestInfo, name: string) {
  await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true });
}

export const isMobile = (info: TestInfo) => info.project.name.startsWith("mobile");

export async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  // Attached, not visible: the content of the Overview is positioned, so its <main> has no height.
  await expect(page.locator("main").first()).toBeAttached();
}
