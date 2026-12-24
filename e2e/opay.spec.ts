import { expect, test } from "@playwright/test";

test("OPay test checkout shows the selected provider and redirects through the hosted payment action", async ({
  page,
}) => {
  const command = async (data: unknown) => {
    const response = await page.request.post("/api/command", {
      headers: { origin: "http://127.0.0.1:3100" },
      data,
    });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  await command({
    action: "signUp",
    name: "Checkout shopper",
    email: "opay-checkout-ui@example.test",
    password: "a-strong-browser-test-password",
    city: "Lagos",
  });
  const state = await (await page.request.get("/api/state")).json();
  const product = state.products.find(
    (product: {
      variants: { size: string; stock: number; reserved: number }[];
    }) =>
      product.variants.some((variant) => variant.stock - variant.reserved > 1),
  );
  const variant = product.variants.find(
    (variant: { stock: number; reserved: number }) =>
      variant.stock - variant.reserved > 1,
  );
  await command({
    action: "addBag",
    items: [{ variantId: variant.id, quantity: 1 }],
  });
  const order = await command({
    action: "checkout",
    key: "opay-checkout-ui",
    city: "Lagos",
    address: "17 Synthetic Example Street, Yaba, Lagos",
    deliveryMode: "consolidated",
  });

  // These are UI fixtures. Real provider status/amount/signature transitions run in opay.test.ts.
  await page.route("**/api/state", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.serviceFlags = { payments: true, paymentProvider: "opay" };
    await route.fulfill({ json: body });
  });
  let checks = 0,
    starts = 0;
  await page.route("**/api/services", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.orderId).toBe(order.id);
    if (body.action === "checkPayment") {
      checks++;
      await route.fulfill({
        json: { id: "opay-ui-fixture", provider: "opay", status: "pending" },
      });
    } else {
      expect(body.action).toBe("startPayment");
      starts++;
      await route.fulfill({
        json: {
          id: "opay-ui-fixture",
          provider: "opay",
          status: "pending",
          url: "https://sandboxcashier.opaycheckout.com/apiCashier/redirect/payment/checkout?orderToken=browser-fixture",
        },
      });
    }
  });
  await page.route("https://sandboxcashier.opaycheckout.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><html lang='en'><head><title>Hosted checkout fixture</title></head><body><h1>Hosted checkout fixture</h1></body></html>",
    }),
  );
  await page.goto("/orders/" + order.id);
  await expect(
    page.getByText("OPAY TEST CHECKOUT", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Simulate successful payment/ }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Check payment status", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("pending");
  expect(checks).toBe(1);
  for (const width of [320, 390, 430, 1440]) {
    await page.setViewportSize({ width, height: 960 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (width === 390)
      await page.screenshot({
        path: "docs/screenshots/opay-checkout-mobile.png",
        fullPage: true,
      });
  }
  await page.getByRole("button", { name: /Continue to OPay/ }).click();
  await expect(page).toHaveURL(/sandboxcashier\.opaycheckout\.com/);
  await expect(
    page.getByRole("heading", { name: "Hosted checkout fixture" }),
  ).toBeVisible();
  expect(starts).toBe(1);
});
