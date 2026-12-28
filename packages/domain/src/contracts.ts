import { z } from "zod";
import { validCountry, countries } from "./international";
import { addressInputSchema, type DeliveryAddress } from "./addresses";
const id = z.string().min(1).max(120),
  text = z.string().min(1).max(1000),
  amount = z.number().int().positive().max(10000000000),
  city = z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[^\u0000-\u001f\u007f]+$/, "Enter a valid city"),
  country = z
    .string()
    .refine(validCountry, "Choose a valid country")
    .optional();
const region = z
  .object({
    id,
    category: z.enum([
      "Jackets",
      "Tops",
      "Jeans",
      "Trousers",
      "Skirts",
      "Shoes",
      "Bags",
    ]),
    colour: z.string().max(40),
    size: z.string().trim().min(1).max(40),
    quantity: z.number().int().min(1).max(10),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().gt(0).max(1),
    height: z.number().gt(0).max(1),
  })
  .refine(
    (r) => r.x + r.width <= 1.001 && r.y + r.height <= 1.001,
    "Region must stay inside the image",
  );
const billingCurrency = z
  .string()
  .refine(
    (value) =>
      Object.values(countries).some((country) => country.currency === value),
    "Choose a supported currency",
  );
export const checkoutQuoteSchema = z.object({
  savedAddressId: id.optional(),
  addressVersion: z.number().int().positive().optional(),
  currency: billingCurrency,
  country: z.string().refine(validCountry, "Choose a valid country"),
  city,
  deliveryMode: z.enum(["consolidated", "split", "station"]),
});
export type CheckoutQuoteInput = z.infer<typeof checkoutQuoteSchema>;
export const commandSchema = z.discriminatedUnion("action", [
  addressInputSchema.extend({
    action: z.literal("saveAddress"),
    id: id.optional(),
    version: z.number().int().positive().optional(),
    makeDefault: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("deleteAddress"),
    id,
    version: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("defaultAddress"),
    id,
    version: z.number().int().positive(),
  }),
  z.object({ action: z.literal("demoLogin"), userId: id }),
  z.object({
    action: z.literal("signIn"),
    email: z.email(),
    password: z.string().max(128),
  }),
  z.object({
    action: z.literal("signUp"),
    name: z.string().min(2).max(70),
    email: z.email(),
    password: z.string().min(12).max(128),
    city,
    country,
  }),
  z.object({
    action: z.literal("sellerSignUp"),
    name: z.string().min(2).max(70),
    email: z.email(),
    password: z.string().min(12).max(128),
    city,
    country,
  }),
  z.object({ action: z.literal("logout") }),
  z.object({ action: z.literal("recover"), email: z.email() }),
  z.object({
    action: z.literal("resetPassword"),
    token: id,
    password: z.string().min(12).max(128),
  }),
  z.object({
    action: z.literal("profile"),
    name: z.string().min(2).max(70),
    city,
    country,
    measurements: z.string().max(500),
    preferences: z.string().max(500),
    bio: z.string().trim().max(160).optional(),
  }),
  z.object({ action: z.literal("deleteAccount") }),
  z.object({ action: z.literal("becomeCreator") }),
  z.object({
    action: z.literal("repostLook"),
    lookId: id,
    caption: z.string().trim().max(250),
  }),
  z.object({ action: z.literal("becomeVendor") }),
  z.object({ action: z.literal("vendorChallenge") }),
  z.object({
    action: z.literal("social"),
    kind: z.enum(["saved", "liked", "following", "blocked", "search"]),
    targetId: z.string().min(1).max(300),
  }),
  z.object({
    action: z.literal("createCollection"),
    name: z.string().trim().min(1).max(60),
  }),
  z.object({
    action: z.literal("renameCollection"),
    id,
    name: z.string().trim().min(1).max(60),
  }),
  z.object({ action: z.literal("deleteCollection"), id }),
  z.object({
    action: z.literal("collectLook"),
    collectionId: id,
    lookId: id,
    include: z.boolean(),
  }),
  z.object({
    action: z.literal("postLook"),
    title: z.string().min(2).max(90),
    caption: z.string().max(500),
    style: z.enum(["Streetwear", "Casual", "Tailored"]),
    mediaId: id,
    originalId: id.optional(),
    items: z
      .array(
        z.object({
          productId: id,
          x: z.number().min(0).max(1),
          y: z.number().min(0).max(1),
        }),
      )
      .min(1)
      .max(10),
  }),
  z.object({
    action: z.literal("addBag"),
    items: z
      .array(
        z.object({
          variantId: id,
          quantity: z.number().int().min(1).max(10),
          lookId: id.optional(),
          expectedPrice: amount.optional(),
        }),
      )
      .min(1)
      .max(20),
  }),
  z.object({
    action: z.literal("updateBag"),
    id,
    quantity: z.number().int().min(0).max(10),
    variantId: id.optional(),
  }),
  z.object({ action: z.literal("approveBag") }),
  z.object({ action: z.literal("negotiateBag"), accept: z.boolean() }),
  z.object({
    action: z.literal("checkout"),
    savedAddressId: id.optional(),
    addressVersion: z.number().int().positive().optional(),
    billingCurrency: billingCurrency.optional(),
    quoteId: id.optional(),
    key: id,
    city,
    country,
    address: z.string().trim().min(3).max(500),
    deliveryMode: z.enum(["consolidated", "split", "station"]),
  }),
  z.object({
    action: z.literal("payment"),
    orderId: id,
    eventId: id,
    result: z.enum(["success", "failure", "delayed"]),
  }),
  z.object({ action: z.literal("cancelOrder"), orderId: id }),
  z.object({ action: z.literal("unavailableLine"), lineId: id }),
  z.object({ action: z.literal("approvePartial"), lineId: id }),
  z.object({
    action: z.literal("createRequest"),
    aiAnalysisId: id.optional(),
    mediaId: id.optional(),
    fixture: z
      .enum(["look-1", "look-2", "look-3", "look-4", "look-5", "look-6"])
      .optional(),
    regions: z.array(region).min(1).max(8),
    budget: amount,
    city,
    country,
    deadline: z.iso.datetime(),
    intent: z.enum([
      "Budget recreation",
      "Upgrade my look",
      "Locally made",
      "As pictured",
    ]),
    preference: z.enum(["similar", "exact"]),
    scope: z.enum(["Full look", "Selected pieces"]),
  }),
  z.object({ action: z.literal("cancelRequest"), id }),
  z.object({
    action: z.literal("addRequestPlan"),
    id,
    key: z.enum(["value", "fastest", "closest"]),
    confirm: z.boolean(),
  }),
  z.object({
    action: z.literal("onboardVendor"),
    name: z.string().min(2).max(70),
    city,
    country,
    kind: z.enum(["Stockist", "Home seller", "Sourcing agent", "Tailor"]),
    consent: z.boolean(),
    challenge: id,
    evidence: id,
  }),
  z.object({
    action: z.literal("reviewVendor"),
    id,
    decision: z.enum(["approved", "suspended", "rejected", "pending"]),
    reason: text,
  }),
  z.object({
    action: z.literal("listProduct"),
    name: z.string().min(2).max(80),
    category: z.enum([
      "Jackets",
      "Tops",
      "Jeans",
      "Trousers",
      "Skirts",
      "Shoes",
      "Bags",
    ]),
    colour: z.string().min(1).max(40),
    price: amount,
    floor: amount,
    pricingModel: z.enum(["commission", "fixed"]).optional(),
    vendorNet: amount.optional(),
    negotiationEnabled: z.boolean().optional(),
    chart: text,
    sizeSystem: z.string().min(2).max(50),
    prepHours: z.number().int().min(0).max(720),
    mediaId: id,
    identity: z.string().max(100),
    variants: z
      .array(
        z.object({
          size: z.string().min(1).max(40),
          stock: z.number().int().min(0).max(10000),
        }),
      )
      .min(1)
      .max(30),
  }),
  z.object({
    action: z.literal("stock"),
    variantId: id,
    stock: z.number().int().min(0).max(10000),
    price: amount.optional(),
  }),
  z.object({
    action: z.literal("offer"),
    requestId: id,
    productId: id,
    variantId: id,
    kind: z.enum(["Exact", "Similar", "Can source", "Can recreate"]),
    price: amount,
    quantity: z.number().int().min(1).max(10),
    leadHours: z.number().int().min(0).max(720),
    expiresHours: z.number().int().min(1).max(168),
    evidence: id,
    identity: z.string().max(100),
  }),
  z.object({ action: z.literal("counterOffer"), id, price: amount }),
  z.object({
    action: z.literal("offerDecision"),
    id,
    decision: z.enum(["accept", "reject", "evidence", "accept-counter"]),
  }),
  z.object({
    action: z.literal("fulfil"),
    lineId: id,
    variantConfirmed: z.boolean(),
    evidence: id,
  }),
  z.object({
    action: z.literal("scan"),
    packageId: id,
    code: id,
    kind: z.enum([
      "collected",
      "hub_received",
      "consolidated",
      "dispatched",
      "failed_pickup",
      "damaged",
      "missing",
    ]),
  }),
  z.object({ action: z.literal("receive"), orderId: id, code: id }),
  z.object({
    action: z.literal("dispute"),
    lineId: id,
    kind: z.enum([
      "Wrong size label",
      "Inaccurate size chart",
      "Different product",
      "Suspected counterfeit",
      "Damaged",
      "Fit exchange",
    ]),
    evidence: text,
  }),
  z.object({
    action: z.literal("resolveDispute"),
    id,
    outcome: z.enum([
      "Refund",
      "Replacement",
      "Fit exchange",
      "Reject",
      "Appeal",
    ]),
    reason: text,
  }),
  z.object({
    action: z.literal("advanceClock"),
    hours: z.number().int().min(1).max(720),
  }),
  z.object({
    action: z.literal("payout"),
    id,
    decision: z.enum(["submit", "confirm", "cancel"]),
  }),
  z.object({ action: z.literal("withdrawReward") }),
  z.object({ action: z.literal("noticeRead") }),
  z.object({
    action: z.literal("ticket"),
    type: z.enum([
      "Report look",
      "Report profile",
      "Support",
      "Appeal vendor decision",
      "Product evidence",
      "Size check",
      "Colour check",
      "Delivery option",
      "Data deletion",
    ]),
    targetId: id.optional(),
    reason: text,
  }),
  z.object({
    action: z.literal("reviewTicket"),
    id,
    status: z.enum(["resolved", "reviewing", "rejected"]),
    reason: text,
  }),
  z.object({
    action: z.literal("policy"),
    commissionBps: z.number().int().min(0).max(2500),
    creatorBps: z.number().int().min(0).max(1000),
    payoutHours: z.number().int().min(0).max(168),
    returnHours: z.number().int().min(1).max(336),
    automaticPayout: z.boolean(),
  }),
]);
export type Command = z.infer<typeof commandSchema>;
export type CommandResult = {
  address?: DeliveryAddress;
  id?: string;
  session?: string;
  logout?: boolean;
  message?: string;
  quote?: { before: number; after: number; savings: number; sharing: string };
  recoveryToken?: string;
};
