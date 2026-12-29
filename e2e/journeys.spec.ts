import {
  test,
  expect,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
const origin = "http://127.0.0.1:3100";
const sellerOrigin = "http://127.0.0.1:3101";
const websites = new WeakMap<APIRequestContext, string>();
const site = (request: APIRequestContext) => websites.get(request) || origin;
async function command(request: APIRequestContext, body: unknown) {
  const input = body as { action: string; userId?: string };
  if (input.action === "demoLogin")
    websites.set(
      request,
      /^(vendor-|admin$|support$|rider$|hub$)/.test(input.userId || "")
        ? sellerOrigin
        : origin,
    );
  return request.post(site(request) + "/api/command", {
    headers: { Origin: site(request) },
    data: body,
  });
}
async function get(request: APIRequestContext, path: string) {
  return request.get(site(request) + path);
}
async function go(page: Page, path: string) {
  return page.goto(site(page.request) + path);
}
async function login(page: Page, userId = "david") {
  expect(
    (await command(page.request, { action: "demoLogin", userId })).ok(),
  ).toBeTruthy();
}

test("guest discovers an outfit from home, signs in, follows, saves and buys only W34 jeans", async ({
  page,
}) => {
  await go(page, "/");
  const first = page.locator(".look-slide").first();
  await expect(first.getByRole("button", { name: "Get this fit" })).toHaveText(
    "Get this fit · ₦118,000",
  );
  await first.getByRole("button", { name: "Follow Kola Ade" }).click();
  await page.getByRole("button", { name: "Continue as David" }).click();
  await first.getByRole("button", { name: "Follow Kola Ade" }).click();
  await expect(
    first.getByRole("button", { name: "Follow Kola Ade" }),
  ).toHaveAttribute("aria-pressed", "true");
  await first.getByRole("button", { name: "Save look", exact: true }).click();
  await expect(
    first.getByRole("button", { name: "Save look", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await page.getByRole("button", { name: "Open Kola Ade’s look" }).click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Open Kola Ade’s look" }),
  ).toBeVisible();
  await go(page, "/");
  await page
    .locator(".look-slide")
    .first()
    .getByRole("button", { name: "Shop Wide-leg jeans", exact: true })
    .click();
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
  await expect(page.getByTestId("bag-total")).toHaveText("₦30,000");
  await page.reload();
  await expect(page.getByTestId("bag-total")).toHaveText("₦30,000");
  expect(
    await page.getByRole("button", { name: /comment|message|chat/i }).count(),
  ).toBe(0);
});
test("whole fit totals, sneakers removal, persistent size selection and ₦124,500 review", async ({
  page,
}) => {
  await login(page, "amaka");
  await go(page, "/look/look-1");
  await expect(page.getByTestId("shop-subtotal")).toHaveText("₦118,000");
  await page
    .getByRole("button", { name: "Remove Low-top sneakers", exact: true })
    .click();
  await expect(page.getByTestId("shop-subtotal")).toHaveText("₦80,000");
  await page
    .getByRole("button", { name: "Include Low-top sneakers", exact: true })
    .click();
  for (const name of [
    "Boxy jacket L",
    "Wine tee M",
    "Wide-leg jeans W34 / L32",
    "Low-top sneakers EU 42",
  ])
    await page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: "Add to bag", exact: true }).click();
  await page.getByRole("button", { name: "Review order", exact: true }).click();
  await page.getByLabel("City", { exact: true }).fill("Lagos");
  await page
    .getByLabel("Delivery address", { exact: true })
    .fill("17 Example Street, Yaba, Lagos");
  await expect(page.getByTestId("bag-total")).toHaveText("₦124,500");
  await page.getByRole("button", { name: "Place demo order" }).click();
  await expect(
    page.getByRole("heading", { name: "Your order", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /Simulate successful payment/ })
    .click();
  await expect(page.locator(".order-summary .status")).toHaveText("paid");
  await page.getByRole("button", { name: "Replay payment event" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Duplicate event ignored",
  );
});
test("creator publishes an original tagged fixture and contact details are rejected by the API", async ({
  page,
}) => {
  await login(page, "creator-1");
  await go(page, "/post");
  await page
    .getByLabel("Look title", { exact: true })
    .fill("My original city look");
  await page
    .getByLabel("Caption", { exact: true })
    .fill("An everyday outfit, made my own.");
  await page
    .getByLabel("Piece to position", { exact: true })
    .selectOption("piece-1-3");
  await page.getByLabel("Horizontal position (%)", { exact: true }).fill("70");
  await page.getByLabel("Vertical position (%)", { exact: true }).fill("60");
  await page
    .getByRole("button", { name: "Position Wide-leg jeans", exact: true })
    .press("ArrowLeft");
  await expect(
    page.getByLabel("Horizontal position (%)", { exact: true }),
  ).toHaveValue("69");
  const canvas = page.locator(".marker-placement-canvas");
  await canvas.scrollIntoViewIfNeeded();
  const bounds = await canvas.boundingBox();
  await page.mouse.click(
    bounds!.x + bounds!.width * 0.4,
    bounds!.y + bounds!.height * 0.65,
  );
  await expect(
    page.getByLabel("Horizontal position (%)", { exact: true }),
  ).toHaveValue("40");
  await expect(
    page.getByLabel("Vertical position (%)", { exact: true }),
  ).toHaveValue("65");
  const ring = await page
    .getByRole("button", { name: "Position Wide-leg jeans", exact: true })
    .boundingBox();
  await page.mouse.move(ring!.x + ring!.width / 2, ring!.y + ring!.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    bounds!.x + bounds!.width * 0.45,
    bounds!.y + bounds!.height * 0.66,
    { steps: 4 },
  );
  await page.mouse.up();
  await expect(
    page.getByLabel("Horizontal position (%)", { exact: true }),
  ).toHaveValue("45");
  await expect(
    page.getByLabel("Vertical position (%)", { exact: true }),
  ).toHaveValue("66");
  await page
    .getByRole("button", { name: "Position Wide-leg jeans", exact: true })
    .press("ArrowRight");
  await page.getByLabel(/I own this original image/).check();
  await page.getByRole("button", { name: "Publish tagged look" }).click();
  await expect(page).toHaveURL("/");
  const state = await (await get(page.request, "/api/state")).json();
  expect(
    state.looks.some(
      (l: { title: string }) => l.title === "My original city look",
    ),
  ).toBeTruthy();
  const created = state.looks.find(
    (look: { title: string }) => look.title === "My original city look",
  );
  const jeans = created.items.find(
    (item: { productId: string }) => item.productId === "piece-1-3",
  );
  expect(jeans.x).toBeCloseTo(0.46, 2);
  expect(jeans.y).toBeCloseTo(0.66, 2);
  const denied = await command(page.request, {
    action: "postLook",
    title: "Call 08012345678",
    caption: "Contact me",
    style: "Streetwear",
    mediaId: "demo:look-1",
    items: [{ productId: "piece-1-3", x: 0.5, y: 0.6 }],
  });
  expect(denied.status()).toBe(400);
});
test("private photo request crops are restricted; approved vendor submits a private offer", async ({
  page,
}) => {
  await login(page);
  await go(page, "/find");
  await page
    .getByLabel("Private reference photograph", { exact: true })
    .setInputFiles("apps/web/public/images/look-1.webp");
  await expect(page.locator(".region-editor img")).toHaveAttribute(
    "src",
    /api\/media/,
  );
  await page.getByLabel("Size, with system", { exact: true }).fill("W34 / L32");
  await page.getByRole("button", { name: "Fynd my pieces" }).click();
  await expect(
    page.getByRole("heading", { name: "My fit requests", exact: true }),
  ).toBeVisible();
  let state = await (await get(page.request, "/api/state")).json();
  const request = state.requests[0];
  expect(request.regions[0].mediaId).toBeTruthy();
  const original = request.mediaId;
  expect(request.status).toBe("review");
  await login(page, "admin");
  const ops = await (await get(page.request, "/api/state")).json();
  const privacyReview = ops.tickets.find(
    (t: { type: string; targetId: string }) =>
      t.type === "Request privacy review" && t.targetId === request.id,
  );
  expect(
    (
      await command(page.request, {
        action: "reviewTicket",
        id: privacyReview.id,
        status: "resolved",
        reason:
          "Photo and garment regions checked; no contact details, QR codes or payment solicitation.",
      })
    ).ok(),
  ).toBeTruthy();
  await login(page, "vendor-pending");
  state = await (await get(page.request, "/api/state")).json();
  expect(state.requests).toHaveLength(0);
  expect((await get(page.request, "/api/media/" + original)).status()).toBe(
    404,
  );
  await login(page, "vendor-lagos");
  state = await (await get(page.request, "/api/state")).json();
  const vendorRequest = state.requests.find(
    (r: { id: string }) => r.id === request.id,
  );
  expect(vendorRequest.budget).toBeUndefined();
  expect(vendorRequest.buyerId).toBeUndefined();
  expect(vendorRequest.mediaId).toBeUndefined();
  expect(
    (
      await get(page.request, "/api/media/" + vendorRequest.regions[0].mediaId)
    ).ok(),
  ).toBeTruthy();
  expect((await get(page.request, "/api/media/" + original)).status()).toBe(
    404,
  );
  await go(page, "/workspace");
  await page.getByRole("button", { name: "Requests", exact: true }).click();
  await page
    .getByRole("button", { name: "Submit structured offer" })
    .first()
    .click();
  await page
    .getByLabel("Exact size", { exact: true })
    .selectOption(
      state.products
        .find((p: { id: string }) => p.id === "piece-1-3")
        .variants.find((v: { size: string }) => v.size === "W34 / L32").id,
    );
  await page
    .getByRole("button", { name: "Submit private offer", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Private structured offer submitted",
  );
  await login(page, "amaka");
  state = await (await get(page.request, "/api/state")).json();
  expect(state.offers).toHaveLength(0);
  await login(page);
  state = await (await get(page.request, "/api/state")).json();
  expect(state.offers).toHaveLength(1);
  expect(state.offers[0].kind).toBe("Similar");
});
test("paid order crosses seller, rider and hub workspaces; one wrong-size claim freezes only that item", async ({
  page,
}) => {
  await login(page, "amaka");
  const initial = await (await get(page.request, "/api/state")).json();
  const order = initial.orders.find(
    (o: { status: string }) => o.status === "paid",
  );
  expect(order).toBeTruthy();
  for (const user of ["vendor-lagos", "vendor-shoes"]) {
    await login(page, user);
    await go(page, "/workspace");
    await page.getByRole("button", { name: "Fulfilment", exact: true }).click();
    await expect(page).toHaveURL(sellerOrigin + "/fulfilment");
    const readyToPrepare = page
      .locator(".vendor-line")
      .filter({ has: page.getByRole("checkbox") });
    await expect(readyToPrepare.first()).toBeVisible();
    for (const task of await readyToPrepare.all()) {
      await task.getByRole("checkbox").check();
      await task
        .getByRole("button", { name: "Confirm exact variant & mark ready" })
        .click();
      await expect(task.locator(".status")).toHaveText("ready");
    }
  }
  async function scan(userId: string, event: string) {
    await login(page, userId);
    await go(page, "/workspace");
    const state = await (await get(page.request, "/api/state")).json();
    for (const parcel of state.orders.find(
      (o: { id: string }) => o.id === order.id,
    ).packages) {
      const task = page
        .locator(".logistics-task")
        .filter({ hasText: parcel.id });
      await task.getByLabel(/Demo package code/).fill(parcel.code);
      await task
        .getByLabel("Handover event", { exact: true })
        .selectOption(event);
      await task.getByRole("button", { name: "Record handover" }).click();
      await expect(task.locator(".status")).toHaveText(
        event.replaceAll("_", " "),
      );
    }
  }
  await scan("rider", "collected");
  await scan("hub", "hub_received");
  await scan("hub", "consolidated");
  await scan("rider", "dispatched");
  await login(page, "amaka");
  await go(page, "/orders/" + order.id);
  await page.getByRole("button", { name: "Acknowledge delivery" }).click();
  await page
    .getByLabel("Receipt code", { exact: true })
    .fill(order.id.slice(-6).toUpperCase());
  await page
    .getByRole("button", { name: "I have received my packages" })
    .click();
  await expect(page.locator(".order-summary .status")).toHaveText("delivered");
  await page
    .locator(".order-line")
    .filter({ hasText: "Low-top sneakers" })
    .getByRole("button", { name: "Report an item issue / request exchange" })
    .click();
  await page
    .getByLabel("What happened?", { exact: true })
    .selectOption("Wrong size label");
  await page
    .getByLabel("Evidence and delivered size label", { exact: true })
    .fill(
      "Ordered EU 42, but the delivered label says EU 40. Synthetic label evidence.",
    );
  await page.getByRole("button", { name: "Open an item case" }).click();
  await expect(page.locator(".case-summary")).toContainText("Wrong size label");
  await login(page, "admin");
  await go(page, "/workspace");
  await page.getByRole("button", { name: "+49 hours", exact: true }).click();
  let state = await (await get(page.request, "/api/state")).json();
  expect(state.payouts).toHaveLength(3);
  await page.getByRole("button", { name: "Cases", exact: true }).click();
  await page
    .getByRole("button", { name: "Review resolution", exact: true })
    .click();
  await page.getByLabel("Resolution", { exact: true }).selectOption("Refund");
  await page
    .getByLabel("Evidence assessment, return logistics and reason", {
      exact: true,
    })
    .fill(
      "Wrong label confirmed against the ordered EU 42 snapshot. Only the sneakers are refunded.",
    );
  await page.getByRole("button", { name: "Record resolution" }).click();
  await expect(page.getByRole("status")).toContainText("Resolution saved");
  await login(page, "creator-1");
  await go(page, "/profile");
  await expect(
    page
      .locator(".earnings-grid > div")
      .filter({ hasText: "available" })
      .locator("b"),
  ).toHaveText("₦1,600");
  state = await (await get(page.request, "/api/state")).json();
  expect(
    state.rewards.filter((r: { status: string }) => r.status === "reversed"),
  ).toHaveLength(1);
});
test("two buyer sessions concurrently reserve the last variant: exactly one checkout succeeds", async ({
  playwright,
}) => {
  const first = await playwright.request.newContext({ baseURL: origin }),
    second = await playwright.request.newContext({ baseURL: origin });
  try {
    await command(first, { action: "demoLogin", userId: "david" });
    await command(second, { action: "demoLogin", userId: "amaka" });
    const state = await (await first.get("/api/state")).json();
    const variant = state.products
      .find((p: { id: string }) => p.id === "piece-1-3-ibadan")
      .variants.find((v: { size: string }) => v.size === "W34 / L32");
    for (const session of [first, second])
      expect(
        (
          await command(session, {
            action: "addBag",
            items: [{ variantId: variant.id, quantity: 1 }],
          })
        ).ok(),
      ).toBeTruthy();
    const checkout = {
      action: "checkout",
      city: "Lagos",
      address: "17 Example Street, Yaba, Lagos",
      deliveryMode: "consolidated",
    };
    const results = await Promise.all([
      command(first, { ...checkout, key: "race-first" }),
      command(second, { ...checkout, key: "race-second" }),
    ]);
    expect(results.map((r) => r.status()).sort()).toEqual([200, 409]);
    const winner = results[0].ok() ? first : second,
      order = await results.find((r) => r.ok())!.json();
    expect(
      (
        await command(winner, { action: "cancelOrder", orderId: order.id })
      ).ok(),
    ).toBeTruthy();
  } finally {
    await first.dispose();
    await second.dispose();
  }
});
test("Explore preserves query and filters across look navigation and back", async ({
  page,
}) => {
  await go(page, "/explore?q=Kola&cat=Streetwear");
  await expect(
    page.getByRole("searchbox", { name: "Search looks or pieces" }),
  ).toHaveValue("Kola");
  await page
    .getByRole("button", { name: "Open Kola Ade’s look" })
    .first()
    .click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(
    page.getByRole("searchbox", { name: "Search looks or pieces" }),
  ).toHaveValue("Kola");
  await expect(
    page.getByRole("button", { name: "Streetwear", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});
test("creator profiles, public bios and attributed reposts preserve original credit; blocking can be undone", async ({
  page,
}) => {
  await login(page, "creator-2");
  await go(page, "/profile");
  await page.getByRole("button", { name: "Edit profile", exact: true }).click();
  await page
    .getByLabel("Public creator bio (optional)", { exact: true })
    .fill("Colour and everyday elegance, from Lagos.");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await go(page, "/look/look-1");
  await page
    .getByRole("button", { name: "Original by Kola Ade", exact: false })
    .click();
  await expect(
    page.getByRole("heading", { name: "Kola Ade", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page
    .getByRole("button", { name: "Repost this look", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Original look by Kola Ade",
  );
  await page
    .getByLabel("Your repost note (optional)", { exact: true })
    .fill("Love the shape of this jacket. Original inspiration by Kola.");
  await page
    .getByRole("button", { name: "Publish attributed repost", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Teni Ojo", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Colour and everyday elegance, from Lagos.", {
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Attributed reposts", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Shop Ivory in the city", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".creator-look-grid")).toContainText(
    "Original by Kola Ade",
  );
  await page.reload();
  await page
    .getByRole("button", { name: "Attributed reposts", exact: true })
    .click();
  await expect(page.locator(".repost-note")).toContainText(
    "Original inspiration by Kola.",
  );
  await page.locator(".creator-page").evaluate((el) => (el.scrollTop = 0));
  await page.screenshot({ path: "docs/screenshots/creator-mobile.png" });
  for (const size of [
    { width: 320, height: 740 },
    { width: 430, height: 932 },
    { width: 1440, height: 1000 },
  ]) {
    await page.setViewportSize(size);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
  await page.screenshot({ path: "docs/screenshots/creator-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "david");
  await go(page, "/creators/creator-2");
  await page
    .getByRole("button", { name: "Follow Teni Ojo", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Following", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Block", exact: true }).click();
  await page
    .getByRole("button", { name: "Block creator", exact: true })
    .click();
  await expect(page).toHaveURL("/explore");
  const blocked = await (await get(page.request, "/api/state")).json();
  expect(
    blocked.creators.some((p: { id: string }) => p.id === "creator-2"),
  ).toBeFalsy();
  expect(blocked.following).not.toContain("creator-2");
  await go(page, "/profile");
  await page
    .getByRole("button", { name: "Blocked profiles", exact: false })
    .click();
  await page
    .getByRole("button", { name: "Unblock Teni Ojo", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "You haven’t blocked any profiles.",
  );
  expect(
    (await (await get(page.request, "/api/state")).json()).creators.some(
      (p: { id: string }) => p.id === "creator-2",
    ),
  ).toBeTruthy();
});
test("private saved collections survive refresh, support edits and keep looks after deletion", async ({
  page,
}) => {
  await login(page, "david");
  const state = await (await get(page.request, "/api/state")).json();
  if (!state.saved.includes("look-2"))
    expect(
      (
        await command(page.request, {
          action: "social",
          kind: "saved",
          targetId: "look-2",
        })
      ).ok(),
    ).toBeTruthy();
  await go(page, "/saved");
  await page
    .getByRole("button", { name: "New collection", exact: true })
    .click();
  await page
    .getByLabel("Collection name", { exact: true })
    .fill("Weekend fits");
  await page
    .getByRole("button", { name: "Create collection", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Weekend fits", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add looks", exact: true }).click();
  await page.getByRole("checkbox").filter({ hasText: "Teni Ojo" }).click();
  await expect(
    page.getByRole("checkbox").filter({ hasText: "Teni Ojo" }),
  ).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Open Teni Ojo’s look", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Weekend fits", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open Teni Ojo’s look", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "docs/screenshots/collections-mobile.png" });
  for (const size of [
    { width: 320, height: 740 },
    { width: 430, height: 932 },
    { width: 1440, height: 1000 },
  ]) {
    await page.setViewportSize(size);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
  await page.screenshot({ path: "docs/screenshots/collections-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  const id = new URL(page.url()).searchParams.get("collection")!;
  await login(page, "amaka");
  const other = await (await get(page.request, "/api/state")).json();
  expect(
    other.collections.some((c: { id: string }) => c.id === id),
  ).toBeFalsy();
  expect(
    (
      await command(page.request, {
        action: "renameCollection",
        id,
        name: "Not mine",
      })
    ).status(),
  ).toBe(404);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Collection unavailable", exact: true }),
  ).toBeVisible();
  await login(page, "david");
  await page.reload();
  await page
    .getByRole("button", { name: "Edit collection", exact: true })
    .click();
  await page
    .getByLabel("Collection name", { exact: true })
    .fill("Weekend plans");
  await page.getByRole("button", { name: "Save name", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Weekend plans", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Organise Teni Ojo’s look", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "Weekend plans", exact: true })
    .click();
  await expect(
    page.getByRole("checkbox", { name: "Weekend plans", exact: true }),
  ).toHaveAttribute("aria-checked", "false");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Open Teni Ojo’s look", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Edit collection", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Delete collection", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete collection", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Open Teni Ojo’s look", exact: true }),
  ).toBeVisible();
  expect(
    (await (await get(page.request, "/api/state")).json()).collections.some(
      (c: { id: string }) => c.id === id,
    ),
  ).toBeFalsy();
});
test("scrolling home retains visible photo search, usable outfit markers and no horizontal overflow", async ({
  page,
}) => {
  for (const viewport of [
    { width: 320, height: 740 },
    { width: 430, height: 932 },
    { width: 1440, height: 1000 },
  ]) {
    await page.setViewportSize(viewport);
    await go(page, "/");
    await expect(page.locator(".hub-photo-action")).toBeInViewport();
    await expect(
      page
        .getByRole("button", { name: /Shopping bag/ })
        .filter({ visible: true }),
    ).toBeInViewport();
    const first = page.locator(".look-slide").first();
    await first.locator(".photo-canvas").scrollIntoViewIfNeeded();
    for (const marker of await first.locator(".product-marker").all()) {
      const box = await marker.boundingBox(),
        photo = await first.locator(".photo-canvas").boundingBox(),
        footer = await first.locator(".look-footer").boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(photo!.x);
      expect(box!.x + box!.width).toBeLessThanOrEqual(photo!.x + photo!.width);
      expect(box!.y).toBeGreaterThanOrEqual(photo!.y);
      expect(box!.y + box!.height).toBeLessThan(footer!.y + 2);
    }
    const purchase = first.getByRole("button", { name: "Get this fit" });
    await purchase.scrollIntoViewIfNeeded();
    await expect(purchase).toBeInViewport();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBeTruthy();
    await page
      .getByRole("button", { name: "Explore", exact: true })
      .filter({ visible: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Explore", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBeTruthy();
  }
});
