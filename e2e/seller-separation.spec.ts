import { test, expect, type APIRequestContext } from "@playwright/test";
const shopper = "http://127.0.0.1:3100",
  seller = "http://127.0.0.1:3101";
const post = (request: APIRequestContext, origin: string, data: unknown) =>
  request.post(origin + "/api/command", { headers: { Origin: origin }, data });
test("shopper and seller websites have separate pages, roles and sessions", async ({
  page,
  context,
  browser,
}) => {
  await page.goto(shopper + "/profile");
  await expect(
    page.getByRole("button", { name: /apply as a seller|open.*workspace/i }),
  ).toHaveCount(0);
  const publicState = await (
    await page.request.get(shopper + "/api/state")
  ).json();
  expect(
    publicState.accounts.every((a: { role: string }) =>
      ["buyer", "creator"].includes(a.role),
    ),
  ).toBeTruthy();
  expect((await page.goto(shopper + "/workspace"))?.status()).toBe(404);
  expect(
    (
      await post(page.request, shopper, {
        action: "demoLogin",
        userId: "vendor-lagos",
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await post(page.request, seller, { action: "demoLogin", userId: "david" })
    ).status(),
  ).toBe(403);
  await page.goto(seller + "/inventory");
  await expect(page).toHaveURL(seller + "/login");
  await expect(
    page.getByRole("heading", { name: "Welcome to your studio." }),
  ).toBeVisible();
  await page.screenshot({ path: "docs/screenshots/seller-login-mobile.png" });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: "docs/screenshots/seller-login-desktop.png" });
  expect(
    (
      await post(page.request, shopper, {
        action: "demoLogin",
        userId: "david",
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await post(page.request, seller, {
        action: "demoLogin",
        userId: "vendor-lagos",
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (await (await page.request.get(shopper + "/api/state")).json()).user.id,
  ).toBe("david");
  expect(
    (await (await page.request.get(seller + "/api/state")).json()).user.id,
  ).toBe("vendor-lagos");
  expect(
    (await post(page.request, shopper, { action: "becomeVendor" })).status(),
  ).toBe(403);
  const cookies = await context.cookies(),
    buyerToken = cookies.find((c) => c.name === "outfynd_shopper_session")!,
    sellerToken = cookies.find((c) => c.name === "outfynd_seller_session")!;
  const forged = await browser.newContext();
  try {
    await forged.addCookies([
      { name: "outfynd_seller_session", value: buyerToken.value, url: seller },
      {
        name: "outfynd_shopper_session",
        value: sellerToken.value,
        url: shopper,
      },
    ]);
    expect(
      (await (await forged.request.get(seller + "/api/state")).json()).user,
    ).toBeNull();
    expect(
      (await (await forged.request.get(shopper + "/api/state")).json()).user,
    ).toBeNull();
    expect(
      (
        await post(forged.request, seller, { action: "vendorChallenge" })
      ).status(),
    ).toBe(401);
  } finally {
    await forged.close();
  }
  await page.goto(seller + "/inventory");
  await expect(
    page.getByRole("heading", { name: "Inventory", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Shopping bag", exact: false }),
  ).toHaveCount(0);
  const product = page.locator(".inventory-product").filter({
    has: page.getByRole("heading", { name: "Boxy jacket", exact: true }),
  });
  await product
    .getByRole("button", { name: "Edit stock", exact: true })
    .click();
  const state = await (await page.request.get(seller + "/api/state")).json(),
    jacket = state.products.find((p: { id: string }) => p.id === "piece-1-1"),
    variant = jacket.variants.find((v: { size: string }) => v.size === "XXL");
  await product
    .getByLabel("Total stock XXL", { exact: true })
    .fill(String(variant.stock + 1));
  await product
    .locator(".variant-table-row")
    .filter({ has: page.getByLabel("Total stock XXL", { exact: true }) })
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(/stock|inventory/i);
  expect(
    (await (await page.request.get(shopper + "/api/state")).json()).products
      .find((p: { id: string }) => p.id === "piece-1-1")
      .variants.find((v: { size: string }) => v.size === "XXL").stock,
  ).toBe(variant.stock + 1);
  await page.screenshot({
    path: "docs/screenshots/seller-inventory-desktop.png",
  });
  for (const viewport of [
    { width: 320, height: 740 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
  ]) {
    await page.setViewportSize(viewport);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
  await page.screenshot({
    path: "docs/screenshots/seller-inventory-mobile.png",
  });
  expect(
    (await post(page.request, seller, { action: "logout" })).ok(),
  ).toBeTruthy();
  expect(
    (await (await page.request.get(shopper + "/api/state")).json()).user.id,
  ).toBe("david");
  await page.goto(shopper + "/profile");
  await expect(
    page.getByRole("button", { name: /seller|workspace/i }),
  ).toHaveCount(0);
});
test("seller registration starts an unapproved business application on the separate website", async ({
  page,
}) => {
  await page.goto(seller + "/login");
  await page
    .getByRole("button", { name: "New here? Apply to sell", exact: true })
    .click();
  await page
    .getByLabel("Your business or owner name", { exact: true })
    .fill("Fresh Thread Studio");
  await page.getByLabel("City", { exact: true }).fill("Lagos");
  await page
    .getByLabel("Business email", { exact: true })
    .fill("fresh-thread@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("strong-test-password");
  await page
    .getByRole("button", { name: "Create seller account", exact: true })
    .click();
  await expect(page).toHaveURL(seller + "/application");
  const state = await (await page.request.get(seller + "/api/state")).json();
  expect(state.user.role).toBe("vendor");
  expect(
    state.vendors.find((v: { ownerId: string }) => v.ownerId === state.user.id)
      .status,
  ).toBe("pending");
  await expect(
    page.getByText("Your application is under review.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Inventory", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "List product", exact: true }),
  ).toBeDisabled();
  expect(
    (await (await page.request.get(shopper + "/api/state")).json()).user,
  ).toBeNull();
});
