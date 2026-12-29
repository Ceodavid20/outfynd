import { test, expect, type Page, type Locator } from "@playwright/test";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const origin = "http://127.0.0.1:3100";
const axePath = createRequire(resolve("package.json")).resolve(
  "axe-core/axe.min.js",
);
test.use({ locale: "en-US", timezoneId: "America/New_York" });
async function command(page: Page, data: unknown) {
  const response = await page.request.post("/api/command", {
    headers: { Origin: origin },
    data,
  });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}
async function signup(page: Page, email: string) {
  await command(page, {
    action: "signUp",
    name: "Address shopper",
    email,
    password: "delivery-address-browser-password",
    country: "NG",
    city: "Lagos",
  });
}
async function fill(
  dialog: Locator,
  fields: {
    label: string;
    country: string;
    city: string;
    address: string;
    region?: string;
    postalCode?: string;
  },
) {
  await dialog.getByLabel("Address label", { exact: true }).fill(fields.label);
  await dialog
    .getByLabel("Recipient name", { exact: true })
    .fill("Zoë Example");
  await dialog
    .getByLabel("Country or region", { exact: true })
    .selectOption(fields.country);
  await dialog.getByLabel("City", { exact: true }).fill(fields.city);
  await dialog
    .getByLabel("Address lines", { exact: true })
    .fill(fields.address);
  if (fields.region)
    await dialog
      .getByLabel("State, province or region (optional)", { exact: true })
      .fill(fields.region);
  if (fields.postalCode)
    await dialog
      .getByLabel("Postal code (optional)", { exact: true })
      .fill(fields.postalCode);
}
async function audit(page: Page) {
  await page.addScriptTag({ path: axePath });
  expect(
    await page.evaluate(async () => {
      const { axe } = window as typeof window & {
        axe: typeof import("axe-core");
      };
      return (
        await axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"],
          },
        })
      ).violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => n.target),
      }));
    }),
  ).toEqual([]);
}

test("private address book supports worldwide addresses, default changes, editing and removal", async ({
  page,
}) => {
  test.setTimeout(90000);
  await signup(page, "address-book@example.test");
  await page.goto("/profile");
  await page
    .getByRole("button", { name: /Delivery addresses.*Your saved places/ })
    .click();
  await expect(page).toHaveURL(/\/addresses$/);
  await page.getByRole("button", { name: "Add address", exact: true }).click();
  let dialog = page.getByRole("dialog", {
    name: "Add delivery address",
    exact: true,
  });
  await fill(dialog, {
    label: "Home",
    country: "CA",
    city: "Montréal",
    address: "25 Rue Exemple\nAppartement 4",
    region: "Québec",
    postalCode: "H2Y 1C6",
  });
  await audit(page);
  await dialog
    .getByRole("button", { name: "Save address", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  const home = page.getByRole("article", { name: "Home address", exact: true });
  await expect(home).toContainText("Default");
  await expect(home).toContainText("Montréal · Québec · H2Y 1C6");
  await page.getByRole("button", { name: "Add address", exact: true }).click();
  dialog = page.getByRole("dialog", {
    name: "Add delivery address",
    exact: true,
  });
  await fill(dialog, {
    label: "Tokyo",
    country: "JP",
    city: "東京都",
    address: "千代田区丸の内1丁目",
  });
  await dialog
    .getByRole("button", { name: "Save address", exact: true })
    .click();
  const tokyo = page.getByRole("article", {
    name: "Tokyo address",
    exact: true,
  });
  await expect(tokyo).toContainText("Japan");
  await tokyo
    .getByRole("button", {
      name: "Make Tokyo the default address",
      exact: true,
    })
    .click();
  await expect(tokyo).toContainText("Default");
  await expect(home).not.toContainText("Default");
  await page.reload();
  await expect(tokyo).toContainText("Default");
  await home.getByRole("button", { name: "Edit Home", exact: true }).click();
  dialog = page.getByRole("dialog", {
    name: "Edit delivery address",
    exact: true,
  });
  await expect(
    dialog.getByLabel("Postal code (optional)", { exact: true }),
  ).toHaveValue("H2Y 1C6");
  await dialog
    .getByLabel("Address lines", { exact: true })
    .fill("42 Rue Exemple\nAppartement 8");
  await dialog
    .getByRole("button", { name: "Save address", exact: true })
    .click();
  await expect(home).toContainText("42 Rue Exemple");
  await audit(page);
  const notification = page.getByRole("button", {
    name: "Dismiss notification",
    exact: true,
  });
  if (await notification.isVisible()) await notification.click();
  await page.locator(".address-book").evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.screenshot({
    path: "docs/screenshots/delivery-addresses-mobile.png",
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await audit(page);
  await expect(
    page
      .getByRole("button", { name: "Country and currency: United States, USD" })
      .filter({ visible: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "docs/screenshots/delivery-addresses-desktop.png",
  });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await tokyo
    .getByRole("button", { name: "Remove Tokyo", exact: true })
    .click();
  dialog = page.getByRole("dialog", {
    name: "Remove delivery address?",
    exact: true,
  });
  await dialog
    .getByRole("button", { name: "Remove address", exact: true })
    .click();
  await expect(tokyo).not.toBeVisible();
  await expect(home).toContainText("Default");
  const seller = await page.request.get("http://127.0.0.1:3101/addresses");
  expect(seller.status()).toBe(404);
});

test("checkout saves an address, rejects stale details and keeps the accepted destination after deletion", async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await signup(page, "address-checkout@example.test");
  const state = await (await page.request.get("/api/state")).json();
  const product = state.products.find(
    (p: { variants: { stock: number; reserved: number }[] }) =>
      p.variants.some((v) => v.stock - v.reserved >= 3),
  );
  const variant = product.variants.find(
    (v: { stock: number; reserved: number }) => v.stock - v.reserved >= 3,
  );
  await command(page, {
    action: "addBag",
    items: [{ variantId: variant.id, quantity: 1 }],
  });
  await page.goto("/review");
  await page
    .getByLabel("Delivery address", { exact: true })
    .fill("17 Original Example Street");
  await page
    .getByRole("button", { name: "Save an address for next time", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Add delivery address",
    exact: true,
  });
  await expect(dialog.getByLabel("Address lines", { exact: true })).toHaveValue(
    "17 Original Example Street",
  );
  await dialog.getByLabel("Address label", { exact: true }).fill("Home");
  await dialog
    .getByRole("button", { name: "Save address", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator(".checkout-address")).toContainText(
    "17 Original Example Street",
  );
  const work = (
    await command(page, {
      action: "saveAddress",
      label: "Work",
      recipient: "Zoë Example",
      country: "NG",
      city: "Lagos",
      address: "22 Office Example Road",
      region: "",
      postalCode: "",
    })
  ).address;
  await page.reload();
  const chooser = page.getByLabel("Saved delivery address", { exact: true });
  await expect(chooser.locator("option:checked")).toContainText("Home");
  const place = page.getByRole("button", {
    name: "Place demo order",
    exact: true,
  });
  await page
    .getByRole("button", { name: "Confirm total in USD", exact: true })
    .click();
  await expect(place).toBeEnabled();
  await chooser.selectOption(work.id);
  await expect(place).toBeDisabled();
  await expect(page.locator(".checkout-address")).toContainText(work.address);
  await page
    .getByRole("button", { name: "Confirm total in USD", exact: true })
    .click();
  await expect(place).toBeEnabled();
  const updated = (
    await command(page, {
      action: "saveAddress",
      ...work,
      address: "99 Revised Example Road",
    })
  ).address;
  await context.setOffline(true);
  await context.setOffline(false);
  await expect(
    page.getByText(
      "This saved address changed. Load its latest details to continue.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(place).toBeDisabled();
  await page
    .getByRole("button", { name: "Use updated address", exact: true })
    .click();
  await expect(page.locator(".checkout-address")).toContainText(
    updated.address,
  );
  await page
    .getByRole("button", { name: "Confirm total in USD", exact: true })
    .click();
  await expect(place).toBeEnabled();
  await place.click();
  await expect(page).toHaveURL(/\/orders\//);
  const destination = page.getByRole("region", {
    name: "Delivery destination",
    exact: true,
  });
  await expect(destination).toContainText(updated.address);
  await command(page, {
    action: "deleteAddress",
    id: updated.id,
    version: updated.version,
  });
  await page.reload();
  await expect(destination).toContainText(updated.address);
  await expect(destination).toContainText(updated.recipient);
  const result = await (await page.request.get("/api/state")).json();
  expect(result.orders[0].country).toBe("NG");
  expect(result.orders[0].billing.currency).toBe("USD");
  expect(
    result.addresses.some((a: { id: string }) => a.id === updated.id),
  ).toBe(false);
  await command(page, { action: "cancelOrder", orderId: result.orders[0].id });
});
