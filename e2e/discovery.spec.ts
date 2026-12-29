import { test, expect } from "@playwright/test";
import type { Bootstrap } from "@outfynd/domain";

const shopper = "http://127.0.0.1:3100";
const seller = "http://127.0.0.1:3101";

test("home search leads to real catalogue filters and a single piece requires an explicit size", async ({
  page,
}) => {
  const response = await page.request.post(shopper + "/api/command", {
    headers: { Origin: shopper },
    data: {
      action: "signUp",
      name: "Catalogue shopper",
      email: "catalogue@example.test",
      password: "catalogue-browser-password",
      country: "NG",
      city: "Lagos",
    },
  });
  expect(response.ok(), await response.text()).toBe(true);
  await page.goto(shopper);
  await page
    .getByRole("button", { name: "Fynd with a photo", exact: true })
    .click();
  await expect(page.locator(".upload-invitation")).toBeVisible();
  await page
    .getByRole("button", { name: "Home", exact: true })
    .filter({ visible: true })
    .click();
  await page
    .getByRole("searchbox", { name: "Search pieces, colours or sellers" })
    .fill("jeans");
  await page
    .getByRole("button", { name: "Search pieces", exact: true })
    .click();
  await expect(page).toHaveURL(/\/shop\?q=jeans/);
  await page
    .getByRole("combobox", { name: "Sort pieces" })
    .selectOption("price-high");
  const state: Bootstrap = await (
    await page.request.get(shopper + "/api/state")
  ).json();
  const jeans = state.products
    .filter(
      (product) =>
        product.name.toLowerCase().includes("jeans") &&
        (!product.moderation || product.moderation === "approved"),
    )
    .sort((a, b) => b.price - a.price);
  await expect(page.locator(".catalogue-card h3")).toHaveText(
    jeans.map((product) => product.name),
  );
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const filters = page.getByRole("dialog", { name: "Find your pieces" });
  await filters.getByLabel("Size", { exact: true }).fill("W34");
  await filters
    .getByLabel("Maximum item price (NGN)", { exact: true })
    .fill("35000");
  await filters.getByRole("checkbox").check();
  await filters.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/max=3500000/);
  await page.reload();
  const expected = jeans.filter(
    (product) =>
      product.price <= 3500000 &&
      product.variants.some(
        (variant) =>
          variant.size.includes("W34") && variant.stock > variant.reserved,
      ),
  );
  expect(expected.length).toBeGreaterThan(0);
  await expect(page.locator(".catalogue-card h3")).toHaveText(
    expected.map((product) => product.name),
  );
  await page
    .getByRole("button", {
      name: "View Wide-leg jeans from Form & Thread",
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(/\/product\/piece-1-3$/);
  await expect(page.getByTestId("shop-subtotal")).toHaveText("₦30,000");
  await page.getByRole("button", { name: "Add to bag", exact: true }).click();
  await expect(page.locator(".form-error[role=alert]")).toContainText(
    "Choose a size",
  );
  await page
    .getByRole("button", { name: "Wide-leg jeans W34 / L32", exact: true })
    .click();
  await page.getByRole("button", { name: "Add to bag", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "My bag", exact: true }),
  ).toBeVisible();
  const updated: Bootstrap = await (
    await page.request.get(shopper + "/api/state")
  ).json();
  expect(updated.bag).toHaveLength(1);
  expect(updated.bag[0]).toMatchObject({
    productId: "piece-1-3",
    size: "W34 / L32",
    quantity: 1,
  });
  expect(updated.bag[0].lookId).toBeUndefined();
});

test("Following shows only the selected creators and survives a refresh", async ({
  page,
}) => {
  const response = await page.request.post(shopper + "/api/command", {
    headers: { Origin: shopper },
    data: {
      action: "signUp",
      name: "Outfit shopper",
      email: "outfit-feed@example.test",
      password: "outfit-feed-browser-password",
      country: "NG",
      city: "Lagos",
    },
  });
  expect(response.ok()).toBe(true);
  await page.goto(shopper + "/explore");
  await page.getByRole("button", { name: "Following", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your followed creators, all here" }),
  ).toBeVisible();
  const state: Bootstrap = await (
    await page.request.get(shopper + "/api/state")
  ).json();
  const creatorId = state.looks[0].postedById || state.looks[0].creatorId;
  const follow = await page.request.post(shopper + "/api/command", {
    headers: { Origin: shopper },
    data: { action: "social", kind: "following", targetId: creatorId },
  });
  expect(follow.ok()).toBe(true);
  await page.reload();
  const expected = state.looks.filter(
    (look) => (look.postedById || look.creatorId) === creatorId,
  );
  await expect(page.locator(".look-tile")).toHaveCount(expected.length);
  await expect(
    page.getByRole("button", { name: "Following", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "For you", exact: true }).click();
  await expect(page.locator(".look-tile")).toHaveCount(state.looks.length);
});

test("seller overview opens inventory, requests and fulfilment from its daily task cards", async ({
  page,
}) => {
  const response = await page.request.post(seller + "/api/command", {
    headers: { Origin: seller },
    data: { action: "demoLogin", userId: "vendor-lagos" },
  });
  expect(response.ok()).toBe(true);
  await page.goto(seller);
  await expect(
    page.getByRole("heading", { name: "Your work queue", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Low-stock variants/ }).click();
  await expect(page).toHaveURL(seller + "/inventory");
  await expect(page.locator(".inventory-product").first()).toBeVisible();
  await page.goto(seller);
  await page.getByRole("button", { name: /Buyer requests/ }).click();
  await expect(page).toHaveURL(seller + "/requests");
  await expect(
    page.getByRole("heading", { name: "Requests", exact: true }),
  ).toBeVisible();
  await page.goto(seller);
  await page.getByRole("button", { name: /Prepare paid pieces/ }).click();
  await expect(page).toHaveURL(seller + "/fulfilment");
  await expect(
    page.getByRole("heading", { name: "Fulfilment", exact: true }),
  ).toBeVisible();
});
