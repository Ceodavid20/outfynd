import type { City, FitRequest, Product } from "./index";
export interface IdentityAdapter {
  verify(
    consent: boolean,
    evidence: string,
  ): { reference: string; outcome: "passed" | "review"; simulated: boolean };
}
export interface MatchingAdapter {
  match(
    request: Pick<FitRequest, "regions" | "fixture" | "country">,
    inventory: Product[],
  ): FitRequest["matches"];
}
export interface NotificationAdapter {
  send(userId: string, title: string): { queued: boolean; simulated: boolean };
}
export interface PaymentAdapter {
  confirm(
    orderId: string,
    event: "success" | "failure" | "delayed",
  ): { confirmed: boolean; simulated: boolean };
}
export interface LogisticsAdapter {
  estimate(
    city: City,
    crossCity: boolean,
  ): { hours: [number, number]; simulated: boolean };
}
export interface ObjectStorageAdapter {
  put(ownerId: string, bytes: Buffer, purpose: string): Promise<string>;
  read(actorId: string, id: string): Promise<Buffer>;
}
export function requireDemo(mode = process.env.OUTFYND_MODE) {
  if (mode !== "demo")
    throw new Error(
      "Live integrations are disabled. Configure and review identity, payment protection, media, notifications and logistics adapters before enabling real transactions.",
    );
}
export const identityAdapter: IdentityAdapter = {
  verify(consent, evidence) {
    requireDemo();
    if (!consent) throw new Error("Verification consent is required");
    return {
      reference: "synthetic-verification",
      outcome: evidence ? "passed" : "review",
      simulated: true,
    };
  },
};
export const matchingAdapter: MatchingAdapter = {
  match(request, inventory) {
    return inventory
      .filter(
        (p) =>
          (p.country || "NG") === (request.country || "NG") &&
          p.variants.some((v) => v.stock - v.reserved > 0) &&
          request.regions.some(
            (r) =>
              r.category.toLowerCase() === p.category.toLowerCase() &&
              (!r.colour ||
                p.colour.toLowerCase().includes(r.colour.toLowerCase())) &&
              p.variants.some(
                (v) => v.size === r.size && v.stock - v.reserved >= r.quantity,
              ),
          ),
      )
      .map((p) => ({
        productId: p.id,
        label:
          request.fixture &&
          p.id.startsWith(request.fixture.replace("look", "piece") + "-")
            ? ("Catalogue fixture" as const)
            : ("Similar" as const),
        reason: request.fixture
          ? "Offline catalogue fixture; confirm the item and variant."
          : "Matches your manual category, colour and size tags. Visual identity has not been verified.",
      }));
  },
};
export const paymentAdapter: PaymentAdapter = {
  confirm(_orderId, event) {
    requireDemo();
    return { confirmed: event === "success", simulated: true };
  },
};
export const notificationAdapter: NotificationAdapter = {
  send() {
    requireDemo();
    return { queued: true, simulated: true };
  },
};
export const logisticsAdapter: LogisticsAdapter = {
  estimate(_city, crossCity) {
    requireDemo();
    return { hours: crossCity ? [72, 120] : [48, 96], simulated: true };
  },
};
