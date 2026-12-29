import { createRequire } from "node:module";
import { resolve } from "node:path";
import { test, expect, type Page } from "@playwright/test";

const axePath = createRequire(resolve("package.json")).resolve(
  "axe-core/axe.min.js",
);
const shopper = "http://127.0.0.1:3100";
const seller = "http://127.0.0.1:3101";

async function audit(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.addScriptTag({ path: axePath });
  const violations = await page.evaluate(async () => {
    const { axe } = window as typeof window & {
      axe: typeof import("axe-core");
    };
    const results = await axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"],
      },
    });
    return results.violations.map((issue) => ({
      id: issue.id,
      impact: issue.impact,
      nodes: issue.nodes.map((node) => ({
        target: node.target,
        message: node.failureSummary,
      })),
    }));
  });
  expect(violations, `Accessibility issues on ${page.url()}`).toEqual([]);
}

for (const width of [390, 1440]) {
  test(`shopper screens pass automated accessibility checks at ${width}px`, async ({
    page,
  }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 1000 });
    for (const [path, selector] of [
      ["/", ".fit-cta"],
      ["/explore", ".look-tile"],
      ["/shop", ".catalogue-card"],
      ["/product/piece-1-1", ".shop-piece"],
      ["/find", ".upload-invitation"],
      ["/look/look-1", ".shop-piece"],
      ["/profile", ".profile-scroll"],
    ]) {
      await page.goto(shopper + path);
      await expect(page.locator(selector).first()).toBeVisible();
      await audit(page);
      if (path === "/") {
        await page
          .getByRole("button", { name: "Open app menu", exact: true })
          .filter({ visible: true })
          .click();
        await expect(
          page.getByRole("dialog", { name: "Your apps", exact: true }),
        ).toBeVisible();
        await audit(page);
        await page.keyboard.press("Escape");
      }
      if (path === "/shop") {
        await page
          .getByRole("button", { name: "Filters", exact: true })
          .click();
        await expect(
          page.getByRole("dialog", { name: "Find your pieces" }),
        ).toBeVisible();
        await audit(page);
        await page.keyboard.press("Escape");
      }
    }
  });
}

test("keyboard shoppers can skip navigation, use a named dialog and resume at the new page", async ({
  page,
}) => {
  await page.goto(shopper + "/");
  await expect(page.locator(".fit-cta").first()).toBeVisible();
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  const follow = page.getByRole("button", {
    name: "Follow Kola Ade",
    exact: true,
  });
  await follow.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", {
    name: "Make the look yours",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  const close = dialog.getByRole("button", { name: "Close dialog" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  expect(
    await dialog.evaluate((element) =>
      element.contains(document.activeElement),
    ),
  ).toBe(true);
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await audit(page);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(follow).toBeFocused();

  const explore = page
    .getByRole("button", { name: "Explore", exact: true })
    .filter({ visible: true });
  await explore.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Explore", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("main")).toBeFocused();
  await expect(explore).toHaveAttribute("aria-current", "page");
  const search = page.getByRole("searchbox", {
    name: "Search looks or pieces",
  });
  await search.fill("ivory");
  await expect(page).toHaveURL(/q=ivory/);
  await expect(search).toBeFocused();
});

test("seller account access and inventory support keyboard navigation and accessible dialogs", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.goto(seller + "/login");
  await expect(
    page.getByLabel("Business email", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to main content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByLabel("Business email", { exact: true }),
  ).toBeFocused();
  await audit(page);

  const response = await page.request.post(seller + "/api/command", {
    headers: { Origin: seller },
    data: { action: "demoLogin", userId: "vendor-lagos" },
  });
  expect(response.ok()).toBeTruthy();
  await page.goto(seller + "/inventory");
  await expect(page.locator(".inventory-product").first()).toBeVisible();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.getByRole("link", { name: "Skip to main content" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    if (width === 390) {
      const heading = await page.locator("main h2").first().boundingBox();
      const navigation = await page.locator(".seller-sidebar").boundingBox();
      expect(heading!.y).toBeGreaterThanOrEqual(
        navigation!.y + navigation!.height,
      );
    }
    await audit(page);
    await page.goto(seller + "/");
    await expect(page.locator(".dashboard-grid")).toBeVisible();
    await audit(page);
    await page
      .getByRole("button", { name: "Open app menu", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Business apps", exact: true }),
    ).toBeVisible();
    await audit(page);
    await page.keyboard.press("Escape");
    await page.goto(seller + "/inventory");
    await expect(page.locator(".inventory-product").first()).toBeVisible();
  }
  const listing = page.getByRole("button", {
    name: "List product",
    exact: true,
  });
  await listing.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", {
    name: "List a real size variant",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await audit(page);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(listing).toBeFocused();

  const overview = page
    .getByRole("button", { name: "Overview", exact: true })
    .filter({ visible: true });
  await overview.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(seller + "/");
  await expect(page.getByRole("main")).toBeFocused();
  await expect(overview).toHaveAttribute("aria-current", "page");
});
