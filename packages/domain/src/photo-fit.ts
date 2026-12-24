import { z } from "zod";
import type { BagItem, Product } from "./index";

const choiceSchema = z.object({
  garmentId: z.string().min(1).max(120),
  productId: z.string().min(1).max(120),
  variantId: z.string().min(1).max(120),
  price: z.number().int().positive().max(10000000000),
});
export type PhotoFitChoice = z.infer<typeof choiceSchema>;
export const photoFitDraftSchema = z.object({
  choices: z
    .array(choiceSchema)
    .max(8)
    .refine(
      (choices) =>
        new Set(choices.map((choice) => choice.garmentId)).size ===
        choices.length,
    ),
  selected: z.array(z.string().min(1).max(120)).max(8),
});
export function reviewPhotoFit(
  choices: readonly PhotoFitChoice[],
  products: readonly Product[],
  bag: readonly Pick<BagItem, "variantId" | "quantity">[] = [],
) {
  const quantities = new Map<string, number>();
  for (const choice of choices)
    quantities.set(
      choice.variantId,
      (quantities.get(choice.variantId) || 0) + 1,
    );
  const inBag = (variantId: string) =>
    bag
      .filter((item) => item.variantId === variantId)
      .reduce((total, item) => total + item.quantity, 0);
  const rows = choices.map((choice) => {
    const product = products.find((product) => product.id === choice.productId),
      variant = product?.variants.find(
        (variant) => variant.id === choice.variantId,
      );
    const quantity =
      (quantities.get(choice.variantId) || 0) + inBag(choice.variantId);
    const issue =
      !product || !variant || variant.stock - variant.reserved <= 0
        ? "unavailable"
        : product.price !== choice.price
          ? "price_changed"
          : quantity > 10
            ? "quantity_limit"
            : quantity > variant.stock - variant.reserved
              ? "insufficient_stock"
              : undefined;
    return { choice, product, variant, issue };
  });
  return {
    rows,
    subtotal: choices.reduce((sum, choice) => sum + choice.price, 0),
    canAdd:
      choices.length > 0 &&
      choices.length <= 8 &&
      new Set(choices.map((choice) => choice.garmentId)).size ===
        choices.length &&
      rows.every((row) => !row.issue),
    items: [...quantities].map(([variantId, count]) => ({
      variantId,
      quantity: count + inBag(variantId),
      expectedPrice: choices.find((choice) => choice.variantId === variantId)!
        .price,
    })),
  };
}
