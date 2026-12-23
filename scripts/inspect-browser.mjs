import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const dir = new URL("../docs/screenshots/", import.meta.url);
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
});
page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));
await page.goto("http://127.0.0.1:3000/");
await page
  .getByRole("button", { name: "Get this fit", exact: false })
  .first()
  .waitFor();
await page.screenshot({ path: new URL("home-mobile.png", dir).pathname });
await page.getByRole("button", { name: "Explore", exact: true }).click();
await page.getByRole("heading", { name: "Explore", exact: true }).waitFor();
await page.screenshot({ path: new URL("explore-mobile.png", dir).pathname });
await page.goto("http://127.0.0.1:3000/look/look-1");
await page.getByRole("button", { name: "Boxy jacket L", exact: true }).click();
await page.getByRole("button", { name: "Wine tee M", exact: true }).click();
await page
  .getByRole("button", { name: "Wide-leg jeans W34 / L32", exact: true })
  .click();
await page
  .getByRole("button", { name: "Low-top sneakers EU 42", exact: true })
  .click();
await page.locator(".shop-scroll").evaluate((el) => (el.scrollTop = 0));
await page.screenshot({ path: new URL("shop-mobile.png", dir).pathname });
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto("http://127.0.0.1:3000/");
await page
  .getByRole("button", { name: "Get this fit", exact: false })
  .first()
  .waitFor();
await page.screenshot({ path: new URL("home-desktop.png", dir).pathname });
console.log("Saved mobile Home, Explore, Shop and desktop Home screens.");
await page.goto(
  new URL("../outfynd-codex/references/outfynd.html", import.meta.url).href,
);
await page
  .locator(".shell")
  .first()
  .getByRole("button", { name: "Shop Wide-leg jeans", exact: true })
  .click();
console.log(
  "Opened the supplied offline interaction example and exercised its jeans hotspot.",
);
await browser.close();
