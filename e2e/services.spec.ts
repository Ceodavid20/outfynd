import { expect, test } from "@playwright/test";

test("external service setup stays private to the seller website and requires provider credentials", async ({
  page,
  request,
  browser,
}) => {
  expect((await request.get("/api/services")).status()).toBe(401);
  await request.post("/api/command", {
    headers: { origin: "http://127.0.0.1:3100" },
    data: { action: "demoLogin", userId: "david" },
  });
  const publicStatus = await request.get("/api/services");
  expect(await publicStatus.json()).toEqual({ payments: false });
  expect(
    (
      await request.post("/api/services", {
        headers: { origin: "http://127.0.0.1:3100" },
        data: {
          action: "testMessage",
          channel: "email",
          key: "shopper-cannot-send",
        },
      })
    ).status(),
  ).toBe(403);
  expect((await page.goto("/services"))!.status()).toBe(404);

  const seller = await browser.newContext({
    baseURL: "http://127.0.0.1:3101",
    viewport: { width: 390, height: 844 },
  });
  try {
    await seller.request.post("/api/command", {
      headers: { origin: "http://127.0.0.1:3101" },
      data: { action: "demoLogin", userId: "admin" },
    });
    const studio = await seller.newPage();
    const errors: string[] = [];
    studio.on("pageerror", (error) => errors.push(error.message));
    await studio.goto("/services");
    await expect(
      studio.getByRole("heading", { name: "Your marketplace connections" }),
    ).toBeVisible();
    await expect(
      studio.getByRole("link", { name: "Open OPay", exact: true }),
    ).toBeVisible();
    await expect(
      studio.getByText("Setup required", { exact: true }),
    ).toHaveCount(6);
    await expect(
      studio.getByRole("button", { name: "Send test email", exact: true }),
    ).toBeDisabled();
    await expect(
      studio.getByRole("button", { name: "Send test SMS", exact: true }),
    ).toBeDisabled();
    for (const width of [320, 390, 430, 1440]) {
      await studio.setViewportSize({ width, height: 960 });
      expect(
        await studio.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (width === 390 || width === 1440)
        await studio.screenshot({
          path: `docs/screenshots/services-${width === 390 ? "mobile" : "desktop"}.png`,
          fullPage: true,
        });
    }
    expect(
      (
        await seller.request.post("/api/services", {
          headers: { origin: "http://127.0.0.1:3101" },
          data: {
            action: "testMessage",
            channel: "email",
            key: "no-provider-keys",
          },
        })
      ).status(),
    ).toBe(503);
    expect(
      (
        await seller.request.post("/api/services", {
          headers: { origin: "http://127.0.0.1:3101" },
          data: { action: "startPayment", orderId: "not-a-seller-order" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await seller.request.post("/api/services", {
          headers: { origin: "https://other.example" },
          data: {
            action: "testMessage",
            channel: "email",
            key: "wrong-origin",
          },
        })
      ).status(),
    ).toBe(403);
    await seller.request.post("/api/command", {
      headers: { origin: "http://127.0.0.1:3101" },
      data: { action: "demoLogin", userId: "vendor-lagos" },
    });
    await studio.reload();
    await expect(
      studio.getByRole("heading", { name: "Verify your business" }),
    ).toBeVisible();
    await expect(
      studio.getByRole("heading", { name: "Test notifications" }),
    ).toHaveCount(0);
    await expect(
      studio.getByRole("button", { name: "Continue to Dojah" }),
    ).toBeDisabled();
    const vendorStatus = await (
      await seller.request.get("/api/services")
    ).text();
    expect(vendorStatus).not.toContain("PAYSTACK_SECRET_KEY");
    expect(vendorStatus).not.toContain("DOJAH_SECRET_KEY");
    expect(
      (
        await seller.request.post("/api/services", {
          headers: { origin: "http://127.0.0.1:3101" },
          data: {
            action: "testMessage",
            channel: "email",
            key: "vendor-cannot-send",
          },
        })
      ).status(),
    ).toBe(403);
    expect(errors).toEqual([]);
  } finally {
    await seller.close();
  }
});
