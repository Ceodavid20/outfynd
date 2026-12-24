import { beforeEach, afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { Store } from "../packages/domain/src/database";
import { Marketplace, DomainError } from "../packages/domain/src/service";
import {
  reviewPhotoFit,
  photoFitDraftSchema,
  type PhotoFitChoice,
} from "../packages/domain/src/index";
process.env.OUTFYND_MODE = "demo";
let market: Marketplace;
beforeEach(() => {
  market = new Marketplace(new Store(":memory:"), true);
});
afterEach(() => market.store.close());
function choice(
  garmentId: string,
  productId: string,
  size: string,
): PhotoFitChoice {
  const product = market.product(productId);
  return {
    garmentId,
    productId,
    variantId: product.variants.find((v) => v.size === size)!.id,
    price: product.price,
  };
}
function outfit() {
  return [
    choice("jacket", "piece-1-1", "L"),
    choice("tee", "piece-1-2", "M"),
    choice("jeans", "piece-1-3", "W34 / L32"),
    choice("shoes", "piece-1-4", "EU 42"),
  ];
}
test("a reviewed photo outfit totals actual confirmed pieces and adds every size together", () => {
  const selections = outfit(),
    review = reviewPhotoFit(selections, market.inventory());
  assert.equal(review.canAdd, true);
  assert.equal(review.subtotal, 11800000);
  assert.equal(review.items.length, 4);
  market.execute(market.user("david"), {
    action: "addBag",
    items: review.items,
  });
  const bag = market.bag("david");
  assert.equal(bag.length, 4);
  assert.deepEqual(
    new Set(bag.map((item) => item.size)),
    new Set(["L", "M", "W34 / L32", "EU 42"]),
  );
  assert.ok(bag.every((item) => !item.lookId));
});
test("photo choices combine duplicate variants and retain the quantity already in the bag", () => {
  const first = choice("first-tee", "piece-1-2", "M"),
    second = { ...first, garmentId: "second-tee" };
  market.execute(market.user("david"), {
    action: "addBag",
    items: [{ variantId: first.variantId, quantity: 1 }],
  });
  const review = reviewPhotoFit(
    [first, second],
    market.inventory(),
    market.bag("david"),
  );
  assert.equal(review.canAdd, true);
  assert.equal(review.subtotal, 3000000);
  assert.equal(review.items.length, 1);
  assert.equal(review.items[0].quantity, 3);
  market.execute(market.user("david"), {
    action: "addBag",
    items: review.items,
  });
  assert.equal(market.bag("david")[0].quantity, 3);
  market.store.run("UPDATE variants SET stock=2 WHERE id=?", first.variantId);
  assert.equal(
    reviewPhotoFit([first, second], market.inventory(), market.bag("david"))
      .rows[0].issue,
    "insufficient_stock",
  );
});
test("changed prices and unavailable choices require review without silently changing the selection", () => {
  const selected = choice("jeans", "piece-1-3", "W34 / L32");
  market.execute(market.user("vendor-lagos"), {
    action: "stock",
    variantId: selected.variantId,
    stock: 4,
    price: 3200000,
  });
  let review = reviewPhotoFit([selected], market.inventory());
  assert.equal(review.canAdd, false);
  assert.equal(review.rows[0].issue, "price_changed");
  assert.equal(review.subtotal, 3000000);
  market.store.run(
    "UPDATE variants SET stock=0 WHERE id=?",
    selected.variantId,
  );
  review = reviewPhotoFit([selected], market.inventory());
  assert.equal(review.rows[0].issue, "unavailable");
  assert.equal(review.canAdd, false);
  assert.equal(
    reviewPhotoFit(
      [{ ...selected, variantId: "missing-size" }],
      market.inventory(),
    ).canAdd,
    false,
  );
});
test("the server rejects a stale confirmed price and rolls back the entire outfit addition", () => {
  const selections = outfit(),
    review = reviewPhotoFit(selections, market.inventory());
  market.execute(market.user("vendor-lagos"), {
    action: "stock",
    variantId: selections[2].variantId,
    stock: 4,
    price: 3200000,
  });
  assert.throws(
    () =>
      market.execute(market.user("david"), {
        action: "addBag",
        items: review.items,
      }),
    (error) =>
      error instanceof DomainError &&
      error.status === 409 &&
      /price.*changed/.test(error.message),
  );
  assert.equal(market.bag("david").length, 0);
});
test("late stock changes roll back all new pieces while leaving existing bag items intact", () => {
  const selected = outfit(),
    review = reviewPhotoFit(selected, market.inventory());
  const prior = choice("prior", "piece-5-1", "M");
  market.execute(market.user("david"), {
    action: "addBag",
    items: [{ variantId: prior.variantId, quantity: 1 }],
  });
  market.store.run(
    "UPDATE variants SET stock=0 WHERE id=?",
    selected[3].variantId,
  );
  assert.throws(
    () =>
      market.execute(market.user("david"), {
        action: "addBag",
        items: review.items,
      }),
    /insufficient stock/,
  );
  assert.deepEqual(
    market.bag("david").map((item) => item.variantId),
    [prior.variantId],
  );
});
test("saved fit selections reject invalid prices and duplicate garment identifiers", () => {
  const selected = choice("one", "piece-1-3", "W34 / L32");
  assert.equal(
    photoFitDraftSchema.safeParse({ choices: [selected], selected: ["one"] })
      .success,
    true,
  );
  for (const choices of [
    [selected, selected],
    [{ ...selected, price: -1 }],
    [{ ...selected, price: 1.5 }],
    [{ ...selected, variantId: "" }],
  ])
    assert.equal(
      photoFitDraftSchema.safeParse({ choices, selected: ["one"] }).success,
      false,
    );
  assert.equal(reviewPhotoFit([], market.inventory()).canAdd, false);
  assert.equal(
    reviewPhotoFit([selected, selected], market.inventory()).canAdd,
    false,
  );
});
