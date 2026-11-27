// Start the app on port 3100, then run with the same optional Playwright setup
// documented for scripts/check-fullscreen.mjs.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { join } from "node:path";
import { tmpdir } from "node:os";

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
  headless: true, args: ["--enable-unsafe-swiftshader"] });
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3100";

// Read the composited WebGL frame in the same animation frame in which it is
// drawn, since the renderer intentionally does not preserve its drawing buffer.
async function checkAlpha(page, label) {
  const pixels = await page.locator(".wheel3d canvas").evaluate((canvas) => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const ctx = copy.getContext("2d");
      ctx.drawImage(canvas, 0, 0);
      const alpha = (x, y) => ctx.getImageData(x, y, 1, 1).data[3];
      const w = copy.width, h = copy.height;
      resolve({ corners: [alpha(1, 1), alpha(w - 2, 1), alpha(1, h - 2), alpha(w - 2, h - 2)],
        center: alpha(Math.floor(w / 2), Math.floor(h / 2)),
        contextAlpha: canvas.getContext("webgl2").getContextAttributes().alpha,
        wrapperBackground: getComputedStyle(canvas.closest(".wheel-video")).backgroundColor });
    }));
  }));
  assert.equal(pixels.contextAlpha, true, label);
  assert.deepEqual(pixels.corners, [0, 0, 0, 0], `${label}: canvas must have no opaque backdrop`);
  assert.equal(pixels.center, 255, `${label}: wheel remains opaque`);
  assert.equal(pixels.wrapperBackground, "rgba(0, 0, 0, 0)", label);
  console.log(`PASS ${label}: transparent corners, opaque wheel, transparent wrapper`);
}

try {
  for (const [width, height] of [[1920,1080], [1440,900], [1366,768], [1024,768], [390,844]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.addInitScript(() => {
      Element.prototype.requestFullscreen = () => Promise.reject(new Error("Test expanded fallback"));
    });
    await page.goto(base);
    await page.locator(".wheel3d canvas").waitFor();
    await checkAlpha(page, `normal ${width}x${height}`);
    if (width === 390 || width === 1920) await page.screenshot({ path: join(tmpdir(), `casinova-seamless-normal-${width}.png`) });
    await page.getByRole("button", { name: "Enter Fullscreen" }).click();
    await page.locator(".is-fullscreen").waitFor();
    await checkAlpha(page, `fullscreen ${width}x${height}`);
    if (width === 390 || width === 1920) await page.screenshot({ path: join(tmpdir(), `casinova-seamless-fullscreen-${width}.png`) });
    if (width === 1440) {
      await page.waitForFunction(() => !!document.querySelector(".is-spinning"));
      await checkAlpha(page, "active spin");
      await page.setViewportSize({ width: 390, height: 844 });
      await checkAlpha(page, "resized during spin");
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector(".is-fullscreen"));
      await checkAlpha(page, "exit during spin");
      await page.waitForFunction(() => !!document.querySelector(".rl-status.is-result"));
      await checkAlpha(page, "dimmed result");
    }
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(base);
  await page.locator(".wheel3d canvas").waitFor();
  await page.getByRole("button", { name: "Enter Fullscreen" }).click();
  await page.locator(".is-fullscreen").waitFor();
  assert.equal(await page.evaluate(() => !!document.fullscreenElement), true);
  await checkAlpha(page, "native fullscreen");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector(".is-fullscreen"));
  await checkAlpha(page, "native fullscreen exit");
  await page.close();
} finally { await browser.close(); }
