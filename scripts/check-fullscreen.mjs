// Run after starting the app: node scripts/check-fullscreen.mjs
// Browser tooling is optional: npm install --no-save --package-lock=false playwright
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { tmpdir } from "node:os";
import { join } from "node:path";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3100";
const sizes = [[1920,1080], [1440,900], [1366,768], [1024,768], [390,844]];
try {
  for (const [width, height] of sizes) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.addInitScript(() => {
      Element.prototype.requestFullscreen = () => Promise.reject(new Error("Fullscreen blocked for fallback test"));
    });
    await page.goto(base);
    await page.locator(".wheel3d canvas").waitFor();
    const canvas = await page.locator(".wheel3d canvas").elementHandle();
    await page.getByRole("button", { name: "Enter Fullscreen" }).click();
    await page.locator(".is-fullscreen").waitFor();
    const layout = await page.evaluate(() => {
      const box = (s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
      };
      return {
        root: box(".is-fullscreen"), stage: box(".stage"), wheel: box(".wheel-video"), board: box(".board"),
        header: box(".game-bar"), toggle: box(".game-fullscreen-toggle"),
        hiddenNav: getComputedStyle(document.querySelector(".topbar")).display === "none",
        scrollable: document.querySelector(".board").scrollHeight > document.querySelector(".board").clientHeight,
      };
    });
    assert.equal(layout.root.width, width);
    assert.equal(layout.root.height, height);
    assert.equal(layout.hiddenNav, true);
    assert.ok(layout.wheel.width > 100);
    assert.ok(Math.abs(layout.wheel.width - layout.wheel.height) < 1);
    assert.ok(layout.wheel.x >= layout.stage.x && layout.wheel.right <= layout.stage.right + 1);
    assert.ok(layout.wheel.y >= layout.header.bottom && layout.wheel.bottom <= layout.board.y + 1);
    assert.ok(layout.toggle.right <= width && layout.toggle.bottom <= layout.header.bottom);
    assert.ok(await canvas.evaluate((el) => el.isConnected), "Renderer must not remount");
    if (width === 390) {
      await page.locator(".rl-details summary").click();
      await page.getByRole("tab", { name: "Statistics" }).click();
      assert.ok(await page.getByRole("heading", { name: "Last 100 spins" }).isVisible());
      await page.locator(".rl-details summary").click();
    }
    if (width === 390 || width === 1920) {
      // Allow the ResizeObserver and WebGL frame to complete before capture.
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(tmpdir(), `casinova-fullscreen-${width}.png`) });
    }
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".is-fullscreen"));
    assert.equal(await page.locator(".topbar").isVisible(), true);
    assert.ok(await canvas.evaluate((el) => el.isConnected));
    console.log(`PASS fallback ${width}x${height}: wheel ${Math.round(layout.wheel.width)}px; board scroll ${layout.scrollable}`);
    await page.close();
  }

  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(base);
    const bet = page.getByRole("button", { name: "Bet on 7", exact: true });
    await bet.click();
    const total = () => page.locator(".game-bar .gb-item").nth(1).innerText();
    const balance = () => page.evaluate(() => localStorage.getItem("casinova-demo-wallet"));
    const round = await page.locator(".gb-muted").innerText();
    const initialBet = await total();
    const initialBalance = await balance();
    const canvas = await page.locator(".wheel3d canvas").elementHandle();
    await page.getByRole("button", { name: "Enter Fullscreen" }).click();
    await page.locator(".is-fullscreen").waitFor();
    assert.equal(await total(), initialBet);
    assert.equal(await balance(), initialBalance);
    await page.getByRole("button", { name: "x2 Double" }).click();
    assert.notEqual(await total(), initialBet);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    assert.equal(await total(), initialBet);
    await page.getByRole("button", { name: "Clear", exact: true }).click();
    await bet.click();
    await page.waitForFunction(() => !!document.querySelector(".rl-status.is-spinning"));
    const spinningBet = await total();
    const spinningBalance = await balance();
    await page.getByRole("button", { name: "Exit Fullscreen" }).click();
    await page.getByRole("button", { name: "Enter Fullscreen" }).click();
    assert.ok(await page.locator(".rl-status.is-spinning").isVisible());
    assert.equal(await total(), spinningBet);
    assert.equal(await balance(), spinningBalance);
    assert.equal((await page.locator(".gb-muted").innerText()).split(" · ")[0], round.split(" · ")[0]);
    assert.ok(await canvas.evaluate((el) => el.isConnected));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.setViewportSize({ width: 1366, height: 768 });
    assert.ok(await canvas.evaluate((el) => el.isConnected));
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.fullscreenElement && !document.querySelector(".is-fullscreen"));
    // Wait for settlement and the following betting window to verify rebet.
    await page.waitForFunction(() => !!document.querySelector(".rl-status.is-result"));
    const result = await page.locator(".wb-num").innerText();
    await page.getByRole("button", { name: "Enter Fullscreen" }).click();
    assert.equal(await page.locator(".wb-num").innerText(), result);
    await page.waitForFunction(() => !!document.querySelector(".rl-status.is-betting"));
    await page.getByRole("button", { name: "Rebet", exact: true }).click();
    assert.equal(await total(), initialBet);
    console.log("PASS betting actions, active spin, resize, result preservation, native Escape, rebet");
    await page.close();
  }

  for (const route of ["/", "/candy", "/jet-rush"]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(base + route);
    await page.getByRole("button", { name: "Enter Fullscreen" }).click();
    await page.locator(".is-fullscreen").waitFor();
    assert.equal(await page.evaluate(() => !!document.fullscreenElement), true);
    await page.getByRole("button", { name: "Exit Fullscreen" }).click();
    await page.waitForFunction(() => !document.querySelector(".is-fullscreen"));
    assert.equal(await page.evaluate(() => document.fullscreenElement), null);
    console.log(`PASS native enter/exit ${route}`);
    await page.close();
  }
} finally { await browser.close(); }
