import { test, expect, type Page } from "@playwright/test";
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
async function setup(page: Page, email: string) {
  await command(page, {
    action: "signUp",
    name: "Native currency shopper",
    email,
    password: "native-currency-test-password",
    country: "NG",
    city: "Lagos",
  });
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
  await expect(
    page.getByRole("button", { name: "Confirm total in USD", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Delivery address", { exact: true })
    .fill("17 Example Street");
  return product;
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

test("native demo checkout confirms a server quote and keeps its invoice currency after preference changes", async ({
  page,
}) => {
  test.setTimeout(90000);
  const product = await setup(page, "native-checkout@example.test");
  const place = page.getByRole("button", {
    name: "Place demo order",
    exact: true,
  });
  await expect(place).toBeDisabled();
  const responsePromise = page.waitForResponse("**/api/checkout-quote");
  await page
    .getByRole("button", { name: "Confirm total in USD", exact: true })
    .click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  const quote = await response.json();
  expect(quote.currency).toBe("USD");
  expect(quote.sourceSubtotal).toBe(product.price);
  expect(quote.subtotal + quote.delivery).toBe(quote.total);
  const exact = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(quote.total / 100);
  await expect(page.getByTestId("bag-total")).toHaveText(exact);
  await expect(place).toBeEnabled();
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
  await page.screenshot({
    path: "docs/screenshots/native-checkout-mobile.png",
  });
  await place.click();
  await expect(page).toHaveURL(/\/orders\//);
  await expect(page.getByTestId("invoice-total")).toHaveText(exact);
  const state = await (await page.request.get("/api/state")).json();
  const order = state.orders[0];
  expect(order.currency).toBe("NGN");
  expect(order.total).toBe(quote.sourceTotal);
  expect(order.billing).toMatchObject({
    currency: "USD",
    total: quote.total,
    quoteId: quote.id,
  });
  await page
    .getByRole("button", {
      name: "Simulate successful payment · " + exact,
      exact: true,
    })
    .click();
  await expect(page.locator(".order-summary .status")).toHaveText("paid");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await changeCountry(page, "JP");
  await expect(page.getByTestId("invoice-total")).toHaveText(exact);
  await page.reload();
  await expect(page.getByTestId("invoice-total")).toHaveText(exact);
  await page.screenshot({
    path: "docs/screenshots/native-invoice-desktop.png",
  });
});

test("changing the bag invalidates a quote and checkout ignores browser-supplied prices", async ({
  page,
}) => {
  await page.clock.install();
  const product = await setup(page, "native-checkout-changes@example.test");
  const blocked = await page.request.post("/api/checkout-quote", {
    data: {
      currency: "USD",
      country: "NG",
      city: "Lagos",
      deliveryMode: "consolidated",
    },
  });
  expect(blocked.status()).toBe(403);
  const priced = await page.request.post("/api/checkout-quote", {
    headers: { Origin: origin },
    data: {
      currency: "USD",
      country: "NG",
      city: "Lagos",
      deliveryMode: "consolidated",
      rate: 99,
      total: 1,
    },
  });
  expect(priced.status()).toBe(200);
  const quote = await priced.json();
  expect(quote.rate).toBe(0.001);
  expect(quote.total).toBeGreaterThan(1);
  await page
    .getByRole("button", { name: "Confirm total in USD", exact: true })
    .click();
  const place = page.getByRole("button", {
    name: "Place demo order",
    exact: true,
  });
  await expect(place).toBeEnabled();
  await page
    .getByRole("button", {
      name: "Increase " + product.name + " quantity",
      exact: true,
    })
    .click();
  await expect(place).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Confirm total in USD", exact: true }),
  ).toBeVisible();
  const stale = await page.request.post("/api/command", {
    headers: { Origin: origin },
    data: {
      action: "checkout",
      key: "stale-native-quote",
      country: "NG",
      city: "Lagos",
      address: "17 Example Street",
      deliveryMode: "consolidated",
      billingCurrency: "USD",
      quoteId: quote.id,
    },
  });
  expect(stale.status()).toBe(409);
  await expect(page.locator(".cost-breakdown")).not.toContainText(
    "Confirmed total",
  );
  await page
    .getByRole("button", { name: "Confirm total in USD", exact: true })
    .click();
  await expect(place).toBeEnabled();
  await page.clock.fastForward(6 * 60000);
  await expect(place).toBeDisabled();
  await expect(
    page.getByText("Your total expired. Confirm a fresh total to continue.", {
      exact: true,
    }),
  ).toBeVisible();
});
