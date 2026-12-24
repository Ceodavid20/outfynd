import {
  deliveryQuote,
  type BasketPlan,
  type FitRequest,
  type Product,
  type Vendor,
} from "./index";
type Candidate = {
  product: Product;
  variantId: string;
  quantity: number;
  regionId: string;
  exact: boolean;
  visualRank: number;
};
export function planBasket(
  request: FitRequest,
  inventory: Product[],
  vendors: Vendor[],
  now: string,
): BasketPlan[] {
  const allowed = new Map(
    vendors.filter((v) => v.status === "approved").map((v) => [v.id, v]),
  );
  const horizon =
    (new Date(request.deadline).getTime() - new Date(now).getTime()) / 3600000;
  let combinations: Candidate[][] = [[]];
  for (const region of request.regions) {
    const visualMatches = request.matches.filter(
      (match) =>
        match.regionId === region.id && match.reason.startsWith("Local CLIP"),
    );
    const candidates: Candidate[] = inventory
      .filter(
        (p) =>
          allowed.has(p.vendorId) &&
          (p.country || "NG") === (request.country || "NG") &&
          p.category === region.category &&
          (!region.colour ||
            p.colour.toLowerCase().includes(region.colour.toLowerCase())) &&
          p.prepHours + (p.city === request.city ? 48 : 72) <= horizon,
      )
      .flatMap((p) => {
        const exact =
          !!request.fixture &&
          p.identity?.startsWith(
            "fixture-" + request.fixture.replace("look", "piece") + "-",
          ) === true;
        if (request.preference === "exact" && !exact) return [];
        return p.variants
          .filter(
            (v) =>
              v.size === region.size && v.stock - v.reserved >= region.quantity,
          )
          .map((v) => ({
            product: p,
            variantId: v.id,
            quantity: region.quantity,
            regionId: region.id,
            exact,
            visualRank: visualMatches.some((match) => match.productId === p.id)
              ? visualMatches.findIndex((match) => match.productId === p.id)
              : 10000,
          }));
      })
      .sort((a, b) => a.product.price - b.product.price)
      .slice(0, 12);
    if (!candidates.length) return [];
    combinations = combinations
      .flatMap((prior) =>
        candidates
          .filter((candidate) => {
            const count =
              prior
                .filter((p) => p.variantId === candidate.variantId)
                .reduce((n, p) => n + p.quantity, 0) + candidate.quantity;
            const variant = candidate.product.variants.find(
              (v) => v.id === candidate.variantId,
            )!;
            return count <= variant.stock - variant.reserved;
          })
          .map((candidate) => [...prior, candidate]),
      )
      .filter(
        (combo) =>
          combo.reduce((n, p) => n + p.product.price * p.quantity, 0) <=
          Number(request.budget),
      )
      .sort(
        (a, b) =>
          a.reduce((n, p) => n + p.product.price * p.quantity, 0) -
          b.reduce((n, p) => n + p.product.price * p.quantity, 0),
      )
      .slice(0, 512);
  }
  const options = combinations.map((combo) => {
    const subtotal = combo.reduce(
        (n, p) => n + p.product.price * p.quantity,
        0,
      ),
      delivery = deliveryQuote(
        combo.map((c) => c.product),
        request.city,
      ),
      leadHours =
        Math.max(...combo.map((p) => p.product.prepHours)) +
        (combo.some((p) => p.product.city !== request.city) ? 72 : 48);
    return {
      combo,
      subtotal,
      delivery,
      total: subtotal + delivery,
      leadHours,
      sellers: new Set(combo.map((p) => p.product.vendorId)).size,
      exact: combo.filter((p) => p.exact).length,
      visualRank: combo.reduce((n, p) => n + p.visualRank, 0),
      hasVisual: combo.some((p) => p.visualRank < 10000),
      reliability: combo.reduce(
        (n, p) => n + Math.min(200, allowed.get(p.product.vendorId)!.completed),
        0,
      ),
    };
  });
  return (["value", "fastest", "closest"] as const).flatMap((key) => {
    const ranked = [...options].sort((a, b) =>
      key === "fastest"
        ? a.leadHours - b.leadHours || a.total - b.total
        : key === "closest"
          ? b.exact - a.exact ||
            a.visualRank - b.visualRank ||
            a.total - b.total
          : a.total - b.total ||
            a.sellers - b.sellers ||
            b.reliability - a.reliability,
    );
    const best = ranked[0];
    if (!best) return [];
    return [
      {
        key,
        label:
          key === "value"
            ? "Best delivered value"
            : key === "fastest"
              ? "Fastest basket"
              : best.hasVisual
                ? "Closest visual match"
                : "Closest catalogue match",
        items: best.combo.map((c) => ({
          productId: c.product.id,
          variantId: c.variantId,
          quantity: c.quantity,
          regionId: c.regionId,
        })),
        subtotal: best.subtotal,
        delivery: best.delivery,
        total: best.total,
        vendors: best.sellers,
        leadHours: best.leadHours,
        reason: `${best.sellers} approved seller${best.sellers === 1 ? "" : "s"}; sizes and stock checked. ${best.exact}/${best.combo.length} known catalogue fixture identities. ${key === "fastest" ? "Ranks preparation and simulated route time." : key === "closest" ? "Ranks corroborated fixture identity, then reviewed local visual suggestions, then delivered cost. Visual similarity does not verify identity or fit." : "Ranks total delivered cost, then fewer sellers and synthetic delivery history."} No sponsored ranking.`,
      },
    ];
  });
}
