import { test, expect } from "@playwright/test";
import { resolve } from "node:path";
import { modelsReady } from "../packages/ai/src/config";
const origin = "http://127.0.0.1:3100";
test("one private photo builds a complete confirmed outfit, survives refresh and reaches the delivery review", async ({
  page,
}) => {
  test.skip(
    !modelsReady(),
    "Install pinned models with npm run ai:setup to exercise real inference.",
  );
  test.setTimeout(240000);
  const signedUp = await page.request.post("/api/command", {
    headers: { Origin: origin },
    data: {
      action: "signUp",
      name: "Photo fit shopper",
      email: "photo-fit-shopper@example.test",
      password: "photo-fit-test-password",
      city: "Lagos",
    },
  });
  expect(signedUp.ok()).toBeTruthy();
  await page.goto("/find");
  const started = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/ai/analyses") &&
      response.request().method() === "POST",
  );
  await page
    .getByLabel("Private reference photograph")
    .setInputFiles(resolve("apps/web/public/images/look-1.webp"));
  const analysis = await started;
  expect(analysis.status()).toBe(202);
  const { id } = await analysis.json();
  const panel = page.locator(".ai-photo-assistant"),
    review = page.getByRole("region", { name: "Your photo fit", exact: true });
  await expect(panel).toHaveAttribute("data-analysis-status", "completed", {
    timeout: 180000,
  });
  const pieces = [
    {
      category: "Jackets",
      name: "Boxy jacket",
      seller: "Form & Thread",
      size: "L",
      subtotal: "₦35,000",
    },
    {
      category: "Tops",
      name: "Wine tee",
      seller: "Form & Thread",
      size: "M",
      subtotal: "₦50,000",
    },
    {
      category: "Jeans",
      name: "Wide-leg jeans",
      seller: "Form & Thread",
      size: "W34 / L32",
      subtotal: "₦80,000",
    },
    {
      category: "Shoes",
      name: "Low-top sneakers",
      seller: "Sole Studio",
      size: "EU 42",
      subtotal: "₦118,000",
    },
  ];
  async function choose(index: number) {
    const piece = pieces[index];
    await page
      .getByRole("button", {
        name: "Inspect " + piece.category + " piece " + (index + 1),
        exact: true,
      })
      .click();
    await page
      .getByRole("button", {
        name: "Choose " + piece.name + " from " + piece.seller,
        exact: true,
      })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: "Use in my fit", exact: true }),
    ).toBeDisabled();
    await dialog
      .getByRole("button", { name: piece.name + " " + piece.size, exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Use in my fit", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
  }
  for (let index = 0; index < pieces.length; index++) {
    await choose(index);
    await expect(review.locator(".ai-fit-count")).toHaveText(
      index + 1 + " chosen",
    );
    await expect(page.getByTestId("photo-fit-subtotal")).toHaveText(
      pieces[index].subtotal,
    );
    if (index === 1) {
      await page.reload();
      await expect(panel).toHaveAttribute("data-analysis-id", id);
      await expect(panel).toHaveAttribute("data-analysis-status", "completed");
      await expect(review.locator(".ai-fit-count")).toHaveText("2 chosen");
      await expect(review).toContainText("L · Ivory");
      await expect(review).toContainText("M · Wine");
    }
  }
  await review
    .getByRole("button", {
      name: "Remove Low-top sneakers from photo fit",
      exact: true,
    })
    .click();
  await expect(page.getByTestId("photo-fit-subtotal")).toHaveText("₦80,000");
  await choose(3);
  await expect(page.getByTestId("photo-fit-subtotal")).toHaveText("₦118,000");
  for (const viewport of [
    { width: 320, height: 740 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
    { width: 1440, height: 1000 },
  ]) {
    await page.setViewportSize(viewport);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
  await review.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/screenshots/photo-fit-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await review.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/screenshots/photo-fit-mobile.png" });
  const added = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/command") &&
      response.request().method() === "POST" &&
      response.request().postDataJSON()?.action === "addBag",
  );
  await page
    .getByRole("button", { name: "Add 4 chosen pieces to bag", exact: true })
    .click();
  const addResponse = await added;
  expect(addResponse.ok()).toBeTruthy();
  expect(addResponse.request().postDataJSON().items).toHaveLength(4);
  expect(
    addResponse
      .request()
      .postDataJSON()
      .items.every(
        (item: { expectedPrice?: number; quantity: number }) =>
          item.expectedPrice && item.quantity === 1,
      ),
  ).toBeTruthy();
  await expect(page).toHaveURL("/bag");
  await expect(page.getByTestId("bag-total")).toHaveText("₦118,000");
  const state = await (await page.request.get("/api/state")).json();
  expect(state.bag).toHaveLength(4);
  expect(
    state.bag.every((item: { lookId?: string }) => !item.lookId),
  ).toBeTruthy();
  expect(state.bag.map((item: { size: string }) => item.size).sort()).toEqual(
    ["L", "M", "W34 / L32", "EU 42"].sort(),
  );
  await page.getByRole("button", { name: "Review order", exact: true }).click();
  await page.getByLabel("City", { exact: true }).selectOption("Lagos");
  await page
    .getByLabel("Delivery address", { exact: true })
    .fill("17 Example Street, Yaba, Lagos");
  await expect(page.getByTestId("bag-total")).toHaveText("₦124,500");
  await page.goto("/find");
  await expect(panel).toHaveAttribute("data-analysis-status", "completed");
  await expect(review.locator(".ai-fit-count")).toHaveText("0 chosen");
});
