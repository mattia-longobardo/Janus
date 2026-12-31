import { expect, test } from "@playwright/test";

import { isMobile, watch } from "../helpers";
import { open, ROUTES } from "../routes";

// The 3D board: fallbacks, user preferences, and the contrast of text on glass over the real scene.
const overview = ROUTES.find((r) => r.name === "overview")!;
const board = ROUTES.find((r) => r.name === "board")!;

test("without WebGL2 the groups are on a flat grid, with no error", async ({ page }, info) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === "webgl2" ? null : (real as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof real;
  });
  const problems = watch(page);
  await open(page, isMobile(info) ? board : overview);
  await page.getByRole("button", { name: /People/ }).first().click();
  await expect(page.getByText("LAPTOP_A").filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("a still board draws nothing", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const w = window as unknown as { frames3d: number };
    w.frames3d = 0;
    const draw = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function (...args) { w.frames3d += 1; return draw.apply(this, args); };
  });
  await open(page, isMobile(info) ? board : overview);
  await expect(page.locator(".stage.is-in")).toBeVisible();
  await page.waitForTimeout(1500);
  const count = () => page.evaluate(() => (window as unknown as { frames3d: number }).frames3d);
  const before = await count();
  expect(before).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  // A refresh of the data may draw one frame (about 16 calls); a loop would draw some ninety.
  expect((await count()) - before).toBeLessThan(50);
});

test("a board gives its WebGL contexts back when it closes", async ({ page }, info) => {
  await page.addInitScript(() => {
    const made: WebGL2RenderingContext[] = [];
    Object.assign(window, { made });
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      const gl = (real as (...a: unknown[]) => unknown).call(this, type, ...rest);
      if (type === "webgl2" && gl && !made.includes(gl as WebGL2RenderingContext)) made.push(gl as WebGL2RenderingContext);
      return gl;
    } as typeof real;
  });
  await open(page, isMobile(info) ? board : overview);
  await expect(page.locator(".stage.is-in")).toBeVisible();
  const alive = () => page.evaluate(() => (window as unknown as { made: WebGL2RenderingContext[] }).made.filter((gl) => !gl.isContextLost()).length);
  await expect.poll(alive).toBe(1);   // the board; the test context is already gone
  await page.locator(`a[href="${isMobile(info) ? "/map" : "/devices"}"]`).filter({ visible: true }).first().click();
  await expect(page.locator(".stage")).toHaveCount(0);
  await expect.poll(alive).toBe(0);
});

test("choosing a group moves the camera, at once with reduced motion", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, isMobile(info) ? board : overview);
  await expect(page.locator(".stage.is-in")).toBeVisible();
  const label = page.locator('.pins [data-zone]', { hasText: "People" });
  const place = () => label.evaluate((el) => el.style.transform);
  await expect.poll(place).not.toBe("");
  const before = await place();
  await label.click();
  await page.waitForTimeout(150);
  const after = await place();
  expect(after).not.toBe(before);
  await page.waitForTimeout(600);
  expect(await place()).toBe(after);
});

test("reduced transparency makes the glass solid", async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  await open(page, isMobile(test.info()) ? board : overview);
  const glass = await page.locator(".lg").evaluateAll((els) => els.map((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).backdropFilter]));
  expect(glass.length).toBeGreaterThan(0);
  for (const [color, filter] of glass) {
    expect(color).toMatch(/^rgb\(/);
    expect(filter).toBe("none");
  }
});

for (const theme of ["light", "dark"] as const) {
  test(`text on glass has at least 4.5:1 over the scene, ${theme}`, async ({ page, browser }, info) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await open(page, isMobile(info) ? board : overview);
    await expect(page.locator(".stage.is-in")).toBeVisible();
    // Where each text sits and its colour; then the same screen without text, to read the real pixels behind it.
    const texts = await page.evaluate(() => {
      const found: { text: string; color: string; box: [number, number, number, number] }[] = [];
      for (const glass of document.querySelectorAll(".lg")) {
        const clip = glass.getBoundingClientRect();
        const walker = document.createTreeWalker(glass, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const el = node.parentElement!;
          // Disabled controls have no contrast requirement; hidden labels are not painted.
          if (!node.textContent?.trim() || el.closest("button:disabled, .vh, option, select") || !el.checkVisibility()) continue;
          let hidden = false;
          for (let up: Element | null = el; up && up !== glass; up = up.parentElement) hidden ||= getComputedStyle(up).clipPath !== "none";
          if (hidden) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const r = range.getBoundingClientRect();
          const [x0, y0, x1, y1] = [Math.max(r.left, clip.left, 0), Math.max(r.top, clip.top, 0), Math.min(r.right, clip.right, innerWidth), Math.min(r.bottom, clip.bottom, innerHeight)];
          if (x1 - x0 > 2 && y1 - y0 > 2) found.push({ text: node.textContent.trim().slice(0, 30), color: getComputedStyle(el).color, box: [x0, y0, x1, y1] });
        }
      }
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(".lg, .lg * { color: transparent !important; text-decoration-color: transparent !important }");
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      return found;
    });
    expect(texts.length).toBeGreaterThan(5);
    await page.waitForTimeout(400);
    const png = (await page.screenshot({ scale: "css" })).toString("base64");
    const reader = await (await browser.newContext()).newPage();
    const worst = await reader.evaluate(async ({ png, texts }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      const lum = (rgb: number[]) => {
        const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      return texts.map(({ text, color, box: [x0, y0, x1, y1] }) => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const ink = lum([...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3));
        ctx.drawImage(image, 0, 0);
        const { data } = ctx.getImageData(Math.ceil(x0), Math.ceil(y0), Math.max(1, Math.floor(x1 - x0)), Math.max(1, Math.floor(y1 - y0)));
        let low = Infinity;
        for (let i = 0; i < data.length; i += 4) low = Math.min(low, ratio(ink, lum([data[i], data[i + 1], data[i + 2]])));
        return { text, low: Math.round(low * 100) / 100 };
      }).sort((a, b) => a.low - b.low);
    }, { png, texts });
    await reader.context().close();
    info.annotations.push({ type: "glass-contrast", description: `${theme}: ${worst[0].low}:1 (${worst[0].text})` });
    expect(worst.filter((w) => w.low < 4.5)).toEqual([]);
  });
}

test("?fps shows the frame rate, to measure on a real phone", async ({ page }) => {
  test.skip(!isMobile(test.info()), "phone layout only");
  await open(page, { name: "fps", path: "/map?view=board&fps" });
  await expect(page.locator("output")).toHaveText(/^\d+ fps · max \d+ ms$/, { timeout: 15_000 });
});
