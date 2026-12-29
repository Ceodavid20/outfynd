import { test, expect, type Page } from "@playwright/test";
const shopper = "http://127.0.0.1:3100",
  seller = "http://127.0.0.1:3101";
test.use({ locale: "en-US", timezoneId: "America/New_York" });
const rates: Record<string, number> = {
  NGN: 1,
  USD: 0.001,
  GBP: 0.0008,
  EUR: 0.0012,
  JPY: 0.1,
};
async function quotes(page: Page, unavailable = false) {
  await page.route("**/api/region?*", async (route) => {
    const quote = new URL(route.request().url()).searchParams.get("currency")!;
    await route.fulfill({
      json: {
        accountingCurrency: "NGN",
        rate:
          !unavailable && rates[quote]
            ? {
                base: "NGN",
                quote,
                rate: rates[quote],
                date: new Date().toISOString().slice(0, 10),
                fetchedAt: new Date().toISOString(),
              }
            : null,
      },
    });
  });
}
async function changeCountry(page: Page, country: string) {
  await page
    .getByRole("button", { name: /^Country and currency:/ })
    .filter({ visible: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Your country & currency",
    exact: true,
  });
  await dialog
    .getByLabel("Country or region", { exact: true })
    .selectOption(country);
  await dialog
    .getByRole("button", { name: "Save preferences", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
}
test("country detection and saved preferences update real converted prices rather than swapping symbols", async ({
  page,
}) => {
  await quotes(page);
  await page.goto(shopper + "/");
  await expect(
    page.locator(".outfit-price-ticket .retail-ticket-amount").first(),
  ).toHaveText("≈ $118.00");
  await expect(
    page
      .getByRole("button", { name: "Country and currency: United States, USD" })
      .filter({ visible: true }),
  ).toBeVisible();
  await changeCountry(page, "GB");
  await expect(
    page.locator(".outfit-price-ticket .retail-ticket-amount").first(),
  ).toHaveText("≈ £94.40");
  await page.reload();
  await expect(
    page.locator(".outfit-price-ticket .retail-ticket-amount").first(),
  ).toHaveText("≈ £94.40");
  await changeCountry(page, "JP");
  await expect(
    page.locator(".outfit-price-ticket .retail-ticket-amount").first(),
  ).toContainText("11,800");
  await expect(
    page.locator(".outfit-price-ticket .retail-ticket-amount").first(),
  ).not.toContainText("118,000");
  await page.screenshot({
    path: "docs/screenshots/international-shopper-mobile.png",
  });
});
test("localized money and deadline inputs preserve canonical amounts and UTC while changing regions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await quotes(page);
  await page.goto(shopper + "/find");
  const budget = page.getByLabel("Maximum merchandise spend (USD)", {
    exact: true,
  });
  await expect(budget).toHaveValue("50");
  await budget.fill("25.50");
  const stored = page.locator(".request-form input[type=hidden][name=budget]");
  await expect(stored).toHaveValue("2550000");
  const deadline = await page
    .locator(".request-form input[type=hidden][name=deadline]")
    .inputValue();
  await changeCountry(page, "GB");
  await expect(
    page.getByLabel("Maximum merchandise spend (GBP)", { exact: true }),
  ).toHaveValue("20.4");
  await expect(stored).toHaveValue("2550000");
  await expect(
    page.locator(".request-form input[type=hidden][name=deadline]"),
  ).toHaveValue(deadline);
  await page.getByLabel("Your city", { exact: true }).fill("Manchester");
  await expect(page.getByLabel("Your city", { exact: true })).toHaveValue(
    "Manchester",
  );
  await page.screenshot({
    path: "docs/screenshots/international-find-desktop.png",
  });
});
test("seller registration accepts a country and city outside the original demo locations", async ({
  page,
}) => {
  await quotes(page);
  await page.goto(seller + "/login");
  await page
    .getByRole("button", { name: "New here? Apply to sell", exact: true })
    .click();
  await page
    .getByLabel("Your business or owner name", { exact: true })
    .fill("Everywhere Studio");
  await page
    .getByLabel("Country or region", { exact: true })
    .selectOption("CA");
  await page.getByLabel("City", { exact: true }).fill("Montréal");
  await page
    .getByLabel("Business email", { exact: true })
    .fill("everywhere-studio@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("International-passphrase-2026");
  await page
    .getByRole("button", { name: "Create seller account", exact: true })
    .click();
  await expect(page).toHaveURL(seller + "/application");
  const state = await (await page.request.get(seller + "/api/state")).json();
  expect(state.user.country).toBe("CA");
  expect(state.user.city).toBe("Montréal");
  const vendor = state.vendors.find(
    (vendor: { ownerId: string }) => vendor.ownerId === state.user.id,
  );
  expect(vendor.country).toBe("CA");
  expect(vendor.status).toBe("pending");
});
test("unavailable exchange rates clearly retain the original currency", async ({
  page,
}) => {
  await quotes(page, true);
  await page.goto(shopper + "/profile");
  await expect(
    page.getByText(
      "USD conversion is temporarily unavailable. Prices are shown in their original currency, NGN.",
      { exact: true },
    ),
  ).toBeVisible();
  await page.goto(shopper + "/");
  await expect(
    page.locator(".outfit-price-ticket .retail-ticket-amount").first(),
  ).toContainText("NGN");
  await expect(
    page.locator(".outfit-price-ticket .retail-ticket-amount").first(),
  ).not.toContainText("$");
});
