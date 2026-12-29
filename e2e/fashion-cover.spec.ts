import { expect, test } from "@playwright/test";
import type { Bootstrap } from "@outfynd/domain";

const shopper = "http://127.0.0.1:3100";
for (const width of [390, 1440]) {
  test(`fashion cover switches real looks and buys a tagged piece with its original attribution at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    const response = await page.request.post(shopper + "/api/command", {
      headers: { Origin: shopper },
      data: {
        action: "signUp",
        name: "Fashion cover shopper",
        email: `fashion-cover-${width}@example.test`,
        password: "fashion-cover-browser-password",
        country: "NG",
        city: "Lagos",
      },
    });
    expect(response.ok(), await response.text()).toBe(true);
    const state: Bootstrap = await (
      await page.request.get(shopper + "/api/state")
    ).json();
    const second = state.looks[1];
    await page.goto(shopper);
    const cover = page.locator(".runway-cover");
    await cover
      .getByRole("button", { name: "Feature " + second.title, exact: true })
      .click();
    await expect(
      cover.getByRole("button", {
        name: "Feature " + second.title,
        exact: true,
      }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(cover.locator(".cover-photo")).toHaveAttribute(
      "src",
      second.image,
    );
    await cover
      .getByRole("button", { name: "Shop the look", exact: true })
      .click();
    await expect(page).toHaveURL(shopper + "/look/" + second.id);
    await expect(
      page.getByRole("heading", { name: "Shop the look", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(cover.locator(".cover-photo")).toHaveAttribute(
      "src",
      state.looks[0].image,
    );
    await cover
      .getByRole("button", { name: "Inspect Wine tee", exact: true })
      .click();
    const piece = cover.getByRole("button", {
      name: "Shop featured Wine tee",
      exact: true,
    });
    await expect(piece).toContainText("₦15,000");
    await piece.click();
    await expect(page).toHaveURL(/\/look\/look-1\?piece=piece-1-2$/);
    await expect(page.getByTestId("shop-subtotal")).toHaveText("₦15,000");
    await page.getByRole("button", { name: "Add to bag", exact: true }).click();
    await expect(page.locator(".form-error[role=alert]")).toContainText(
      "Choose a size",
    );
    await page.getByRole("button", { name: "Wine tee M", exact: true }).click();
    await page.getByRole("button", { name: "Add to bag", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "My bag", exact: true }),
    ).toBeVisible();
    const updated: Bootstrap = await (
      await page.request.get(shopper + "/api/state")
    ).json();
    expect(updated.bag).toHaveLength(1);
    expect(updated.bag[0]).toMatchObject({
      productId: "piece-1-2",
      lookId: "look-1",
      size: "M",
      quantity: 1,
    });
  });
}
