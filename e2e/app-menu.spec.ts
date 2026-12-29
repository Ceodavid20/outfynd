import { test, expect } from "@playwright/test";
const shopper = "http://127.0.0.1:3100";
const seller = "http://127.0.0.1:3101";

for (const width of [390, 1440]) {
  test(`shopper app menu searches real destinations, restores focus and opens photo search at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(shopper);
    const opener = page
      .getByRole("button", { name: "Open app menu", exact: true })
      .filter({ visible: true });
    await opener.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("dialog", { name: "Your apps", exact: true });
    await expect(menu).toBeVisible();
    await expect(
      menu.getByRole("button", { name: "Close dialog" }),
    ).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    expect(
      await menu.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
    await menu.getByRole("searchbox", { name: "Search apps" }).fill("saved");
    await expect(menu.locator(".app-tile")).toHaveCount(1);
    await expect(
      menu.getByRole("button", { name: "Saved", exact: true }),
    ).toBeVisible();
    await menu
      .getByRole("searchbox", { name: "Search apps" })
      .fill("no-such-app");
    await expect(menu.getByRole("status")).toContainText("No apps match");
    await page.keyboard.press("Escape");
    await expect(menu).not.toBeVisible();
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(
      menu.getByRole("button", {
        name: /Inventory|Payouts|Connected services/,
      }),
    ).toHaveCount(0);
    await menu.getByRole("button", { name: "Fynd", exact: true }).click();
    await expect(page).toHaveURL(shopper + "/find");
    await expect(menu).not.toBeVisible();
    await expect(page.getByRole("main")).toBeFocused();
    await expect(page.locator(".upload-invitation")).toBeVisible();
    await expect(
      page
        .getByRole("button", { name: "Fynd", exact: true })
        .filter({ visible: true }),
    ).toHaveAttribute("aria-current", "page");
  });

  test(`business app menu opens payouts and keeps staff destinations role-specific at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    let response = await page.request.post(seller + "/api/command", {
      headers: { Origin: seller },
      data: { action: "demoLogin", userId: "vendor-lagos" },
    });
    expect(response.ok()).toBe(true);
    await page.goto(seller);
    if (width === 390)
      await page
        .getByRole("navigation", { name: "Seller dock" })
        .getByRole("button", { name: "Apps", exact: true })
        .click();
    else
      await page
        .getByRole("button", { name: "Open app menu", exact: true })
        .click();
    const menu = page.getByRole("dialog", {
      name: "Business apps",
      exact: true,
    });
    await expect(menu).toBeVisible();
    await expect(
      menu.getByRole("button", { name: /Fynd|Saved|Shopping bag/ }),
    ).toHaveCount(0);
    await menu.getByRole("searchbox", { name: "Search apps" }).fill("payout");
    await expect(menu.locator(".app-tile")).toHaveCount(1);
    await menu.getByRole("button", { name: "Payouts", exact: true }).click();
    await expect(page).toHaveURL(seller + "/payouts");
    await expect(menu).not.toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Payouts", exact: true }),
    ).toBeVisible();
    response = await page.request.post(seller + "/api/command", {
      headers: { Origin: seller },
      data: { action: "demoLogin", userId: "rider" },
    });
    expect(response.ok()).toBe(true);
    await page.goto(seller);
    await page
      .getByRole("button", { name: "Open app menu", exact: true })
      .click();
    await expect(
      menu.getByRole("button", {
        name: "Your assigned workspace",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      menu.getByRole("button", {
        name: /Inventory|Payouts|Connected services|Shopping bag/,
      }),
    ).toHaveCount(0);
    await expect(
      menu.getByRole("button", { name: "Business account", exact: true }),
    ).toBeVisible();
  });
}
