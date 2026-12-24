import { test, expect } from "@playwright/test";
import { resolve } from "node:path";
import { modelsReady } from "../packages/ai/src/config";
const origin = "http://127.0.0.1:3100";
test("real photo AI retrieves stock, confirms sizes, adds to bag, refines crops and keeps results private", async ({
  page,
  playwright,
}) => {
  test.skip(
    !modelsReady(),
    "Install the pinned models with npm run ai:setup to run real inference.",
  );
  test.setTimeout(240000);
  const login = async (userId: string) =>
    expect(
      (
        await page.request.post("/api/command", {
          headers: { Origin: origin },
          data: { action: "demoLogin", userId },
        })
      ).ok(),
    ).toBeTruthy();
  expect(
    (
      await page.request.post("/api/ai/analyses", {
        headers: { Origin: origin },
        data: { fixture: "look-1" },
      })
    ).status(),
  ).toBe(401);
  await login("david");
  expect(
    (
      await page.request.post("/api/ai/analyses", {
        headers: { Origin: "https://example.test" },
        data: { fixture: "look-1" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await page.request.post("/api/ai/analyses", {
        headers: { Origin: origin, "Content-Type": "application/json" },
        data: "{",
      })
    ).status(),
  ).toBe(400);
  await page.goto("/find");
  const started = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/ai/analyses") &&
      response.request().method() === "POST",
  );
  await page
    .getByLabel("Private reference photograph")
    .setInputFiles(resolve("apps/web/public/images/look-1.webp"));
  const response = await started;
  expect(response.status()).toBe(202);
  let { id } = await response.json();
  const panel = page.locator(".ai-photo-assistant");
  await expect(panel).toHaveAttribute("data-analysis-status", "completed", {
    timeout: 180000,
  });
  let repeatedPosts = 0;
  const trackPost = (request: { url: () => string; method: () => string }) => {
    if (
      request.url().endsWith("/api/ai/analyses") &&
      request.method() === "POST"
    )
      repeatedPosts++;
  };
  page.on("request", trackPost);
  await page.reload();
  await expect(panel).toHaveAttribute("data-analysis-id", id);
  await expect(panel).toHaveAttribute("data-analysis-status", "completed");
  expect(repeatedPosts).toBe(0);
  page.off("request", trackPost);
  const body = await (await page.request.get("/api/ai/analyses/" + id)).json();
  expect(body.result.provider).toBe("local");
  expect(body.result.detector).toContain("owlvit");
  expect(body.result.embeddingModel).toContain("clip");
  expect(body.result.garments.length).toBeGreaterThan(0);
  expect(body.result.visualRanks).toBeUndefined();
  expect(
    body.result.garments.some(
      (g: { category: string }) => g.category === "Jeans",
    ),
  ).toBeTruthy();
  expect(
    body.result.garments.find(
      (g: { category: string }) => g.category === "Jackets",
    ).matches[0].productId,
  ).toBe("piece-1-1");
  await page
    .getByRole("button", { name: "Inspect Jeans piece 3", exact: true })
    .click();
  await page
    .getByLabel("Filter by size", { exact: true })
    .selectOption("W34 / L32");
  await page
    .getByLabel("Maximum item price (NGN)", { exact: true })
    .fill("1000");
  await expect(
    page.getByText("No stock fits these filters yet.", { exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Maximum item price (NGN)", { exact: true })
    .fill("35000");
  await page
    .getByRole("button", {
      name: "Choose Wide-leg jeans from Form & Thread",
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Add to bag", exact: true }).click();
  await expect(dialog.locator("[role=alert]")).toContainText("Choose a size");
  await dialog
    .getByRole("button", { name: "Wide-leg jeans W34 / L32", exact: true })
    .click();
  await dialog.getByRole("button", { name: "Add to bag", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const shopping = await (await page.request.get("/api/state")).json();
  expect(
    shopping.bag.some(
      (item: { productId: string; variantId: string }) =>
        item.productId === "piece-1-3" &&
        item.variantId ===
          shopping.products
            .find((p: { id: string }) => p.id === "piece-1-3")
            .variants.find((v: { size: string }) => v.size === "W34 / L32").id,
    ),
  ).toBeTruthy();
  await panel.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/screenshots/ai-photo-mobile.png" });
  for (const viewport of [
    { width: 320, height: 740 },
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
  await page.screenshot({ path: "docs/screenshots/ai-photo-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  for (const garment of await page.locator(".ai-garment").all())
    if (!(await garment.innerText()).includes("· Jeans"))
      await garment.getByRole("checkbox").click();
  await page
    .getByRole("button", { name: "Use 1 suggested piece", exact: true })
    .click();
  await expect(
    page.getByLabel("Size, with system", { exact: true }),
  ).toHaveValue("");
  await expect(page.locator(".region-box")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Fynd my pieces", exact: true })
    .click();
  await expect(page.locator(".form-error[role=alert]")).toContainText(
    "Choose a size for piece 1",
  );
  await page.getByLabel("Size, with system", { exact: true }).fill("W34 / L32");
  await page.getByText("Precise region controls", { exact: true }).click();
  await page.getByLabel("x (%)", { exact: true }).fill("35");
  const refinement = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/ai/analyses") &&
      response.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Search these crops with AI", exact: true })
    .click();
  const refinedResponse = await refinement;
  expect(refinedResponse.status()).toBe(202);
  id = (await refinedResponse.json()).id;
  await expect(panel).toHaveAttribute("data-analysis-id", id);
  await expect(panel).toHaveAttribute("data-analysis-status", "completed", {
    timeout: 120000,
  });
  const refined = await (
    await page.request.get("/api/ai/analyses/" + id)
  ).json();
  expect(refined.result.regionSource).toBe("reviewed");
  expect(refined.result.garments).toHaveLength(1);
  expect(refined.result.garments[0].x).toBe(0.35);
  await page
    .getByRole("button", { name: "Use 1 suggested piece", exact: true })
    .click();
  await expect(
    page.getByLabel("Size, with system", { exact: true }),
  ).toHaveValue("W34 / L32");
  await page.getByLabel("Colour", { exact: true }).fill("");
  await page
    .getByRole("button", { name: "Fynd my pieces", exact: true })
    .click();
  await expect(page).toHaveURL("/requests");
  const state = await (await page.request.get("/api/state")).json();
  const request = state.requests.find(
    (r: { aiAnalysisId?: string }) => r.aiAnalysisId === id,
  );
  expect(request).toBeTruthy();
  expect(request.aiModel).toContain("clip");
  expect(request.regions[0].size).toBe("W34 / L32");
  expect(
    request.matches.every((m: { label: string }) => m.label === "Similar"),
  ).toBeTruthy();
  const other = await playwright.request.newContext({ baseURL: origin });
  try {
    await other.post("/api/command", {
      headers: { Origin: origin },
      data: { action: "demoLogin", userId: "amaka" },
    });
    expect((await other.get("/api/ai/analyses/" + id)).status()).toBe(404);
    expect(
      (
        await other.post("/api/ai/analyses", {
          headers: { Origin: origin },
          data: { mediaId: request.mediaId },
        })
      ).status(),
    ).toBe(403);
    expect((await other.get("/api/media/" + request.mediaId)).status()).toBe(
      404,
    );
    expect(
      (
        await other.post("/api/command", {
          headers: { Origin: origin },
          data: { action: "demoLogin", userId: "vendor-lagos" },
        })
      ).status(),
    ).toBe(403);
    expect((await other.get("/api/ai/analyses/" + id)).status()).toBe(404);
  } finally {
    await other.dispose();
  }
});

test("missing local models leave the manual request path usable", async ({
  page,
}) => {
  await page.request.post("/api/command", {
    headers: { Origin: origin },
    data: { action: "demoLogin", userId: "david" },
  });
  await page.route("**/api/ai/analyses", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { available: false, provider: "local" } })
      : route.continue(),
  );
  await page.goto("/find");
  await expect(
    page.getByRole("button", { name: "Analyse photo", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText("Photo AI is unavailable on this server.", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Size, with system", { exact: true }).fill("W34 / L32");
  await page
    .getByRole("button", { name: "Fynd my pieces", exact: true })
    .click();
  await expect(page).toHaveURL("/requests");
});

test("a failed analysis poll shows a useful error and enables retry", async ({
  page,
}) => {
  await page.request.post("/api/command", {
    headers: { Origin: origin },
    data: { action: "demoLogin", userId: "david" },
  });
  await page.route("**/api/ai/analyses", (route) =>
    route.fulfill(
      route.request().method() === "GET"
        ? { json: { available: true, provider: "local" } }
        : { status: 202, json: { id: "test-network-failure" } },
    ),
  );
  await page.route("**/api/ai/analyses/test-network-failure", (route) =>
    route.fulfill({
      status: 503,
      json: {
        error:
          "Local analysis is temporarily unavailable. Use manual tags or retry.",
      },
    }),
  );
  await page.goto("/find");
  await page
    .getByRole("button", { name: "Analyse photo", exact: true })
    .click();
  await expect(page.locator(".ai-photo-assistant [role=alert]")).toContainText(
    "temporarily unavailable",
  );
  await expect(
    page.getByRole("button", { name: "Analyse photo again", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByLabel("Size, with system", { exact: true }),
  ).toBeVisible();
});
