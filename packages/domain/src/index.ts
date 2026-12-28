export { commandSchema, type Command, type CommandResult } from "./contracts";
export type { AIInput, AIAnalysis, AIResult, AIGarment, ImageRect } from "./ai";
export { aiCategories } from "./ai";
export {
  orderBilling,
  type BillingSnapshot,
  type CheckoutQuote,
} from "./billing";
import type { BillingSnapshot } from "./billing";
import { formatMoney, accountingCurrency } from "./international";
export {
  deliveryAddressText,
  type AddressInput,
  type DeliveryAddress,
} from "./addresses";
import type { DeliveryAddress } from "./addresses";
export {
  photoFitDraftSchema,
  reviewPhotoFit,
  type PhotoFitChoice,
} from "./photo-fit";
export type Role =
  "buyer" | "creator" | "vendor" | "admin" | "support" | "rider" | "hub";
export type City = string;
export type Money = number;
export type User = {
  id: string;
  name: string;
  role: Role;
  city: City;
  country?: string;
  email?: string;
  measurements?: string;
  preferences?: string;
  bio?: string;
  deletionRequested?: boolean;
};
export type Vendor = {
  id: string;
  ownerId: string;
  name: string;
  city: City;
  country?: string;
  status: "pending" | "approved" | "suspended" | "rejected";
  tier: "New" | "Established" | "Trusted" | "Elite";
  completed: number;
  kind: "Stockist" | "Home seller" | "Sourcing agent" | "Tailor";
  reason?: string;
  verification: string;
  challenge: string;
  challengeExpiresAt?: string;
  evidence?: string;
  payoutStatus?: string;
};
export type Variant = {
  id: string;
  productId: string;
  size: string;
  stock: number;
  reserved: number;
  sold: number;
};
export type Product = {
  id: string;
  vendorId: string;
  name: string;
  category: string;
  colour: string;
  price: Money;
  currency?: string;
  floor?: Money;
  vendorNet?: Money;
  pricingModel?: "commission" | "fixed";
  negotiationEnabled?: boolean;
  moderation?: "review" | "approved" | "hidden";
  version: number;
  image: string;
  imageKind: "demo reference" | "vendor evidence";
  condition: string;
  city: City;
  country?: string;
  prepHours: number;
  chart: string;
  sizeSystem: string;
  inseam?: string;
  identity?: string;
  variants: Variant[];
};
export type LookItem = { productId: string; x: number; y: number };
export type LookCollection = {
  id: string;
  name: string;
  lookIds: string[];
  createdAt: string;
  updatedAt: string;
};
export type Look = {
  id: string;
  creatorId: string;
  creator: string;
  city: City;
  country?: string;
  style: string;
  title: string;
  caption: string;
  image: string;
  originalId?: string;
  postedById?: string;
  postedBy?: string;
  repostCaption?: string;
  tags: string;
  items: LookItem[];
  total: Money;
  face: [number, number];
};
export type CreatorProfile = {
  id: string;
  name: string;
  city: City;
  country?: string;
  bio: string;
  styles: string[];
  lookCount: number;
  repostCount: number;
  followerCount: number;
  image?: string;
  face?: [number, number];
};
export type BagItem = {
  id: string;
  variantId: string;
  productId: string;
  lookId?: string;
  quantity: number;
  price: Money;
  version: number;
  size: string;
  product: Product;
  negotiatedPrice?: Money;
};
export type Snapshot = {
  productId: string;
  variantId: string;
  name: string;
  size: string;
  colour: string;
  chart: string;
  vendorId: string;
  vendorName: string;
  image: string;
  price: Money;
  version: number;
  quantity: number;
  creatorId?: string;
  sourceLookId?: string;
  pricingModel: "commission" | "fixed";
  vendorNet?: Money;
  rewardBps: number;
  commissionBps: number;
  policyVersion: string;
  payoutHours?: number;
  returnHours?: number;
};
export type OrderLine = {
  id: string;
  orderId: string;
  vendorId: string;
  snapshot: Snapshot;
  status: string;
  amount: Money;
  deliveredAt?: string;
  settledAt?: string;
  evidence?: string;
  variantConfirmed?: boolean;
  reward: Money;
  vendorPayable: Money;
  platform: Money;
};
export type Parcel = {
  id: string;
  orderId: string;
  vendorId: string;
  status: string;
  code: string;
  lines: string[];
  scans: { id: string; kind: string; at: string; actorId: string }[];
  exception?: string;
  assignedRiderId?: string;
  assignedHubId?: string;
};
export type Order = {
  billing?: BillingSnapshot;
  currency?: string;
  id: string;
  buyerId: string;
  status: string;
  subtotal: Money;
  delivery: Money;
  total: Money;
  city: City;
  country?: string;
  address?: string;
  deliveryMode: string;
  createdAt: string;
  reservationUntil: string;
  paymentId?: string;
  paymentProvider?: "paystack-test" | "opay-test";
  lines: OrderLine[];
  packages: Parcel[];
};
export type Region = {
  id: string;
  category:
    "Jackets" | "Tops" | "Jeans" | "Trousers" | "Skirts" | "Shoes" | "Bags";
  colour: string;
  size: string;
  quantity: number;
  x: number;
  y: number;
  width: number;
  height: number;
  mediaId?: string;
};
export type FitRequest = {
  id: string;
  buyerId?: string;
  mediaId?: string;
  fixture?: string;
  regions: Region[];
  budget?: Money;
  city: City;
  country?: string;
  deadline: string;
  expiresAt: string;
  intent: string;
  preference: "similar" | "exact";
  scope: string;
  status: string;
  matches: {
    productId: string;
    regionId?: string;
    label: "Similar" | "Catalogue fixture";
    reason: string;
  }[];
  eligibleVendorIds?: string[];
  createdAt: string;
  plans?: BasketPlan[];
  aiAnalysisId?: string;
  aiModel?: string;
};
export type BasketPlan = {
  key: "value" | "fastest" | "closest";
  label: string;
  items: {
    productId: string;
    variantId: string;
    quantity: number;
    regionId: string;
  }[];
  subtotal: Money;
  delivery: Money;
  total: Money;
  vendors: number;
  leadHours: number;
  reason: string;
};
export type Offer = {
  id: string;
  requestId: string;
  vendorId: string;
  productId: string;
  variantId: string;
  kind: "Exact" | "Similar" | "Can source" | "Can recreate";
  price: Money;
  quantity: number;
  leadHours: number;
  expiresAt: string;
  evidence: string;
  status: string;
  rounds: number;
  counterPrice?: Money;
  identity?: string;
};
export type Dispute = {
  id: string;
  orderId: string;
  lineId: string;
  buyerId: string;
  kind: string;
  status: string;
  evidence: string;
  outcome?: string;
  createdAt: string;
  history: { action: string; at: string; actorId: string }[];
};
export type Notice = {
  id: string;
  title: string;
  detail: string;
  href: string;
  createdAt: string;
  read?: boolean;
};
export type Audit = {
  id: string;
  actorId: string;
  action: string;
  targetId: string;
  detail: string;
  at: string;
};
export type Reward = {
  id: string;
  creatorId: string;
  lineId: string;
  amount: Money;
  status: string;
};
export type Payout = {
  id: string;
  userId: string;
  amount: Money;
  status: string;
  lineIds: string[];
  createdAt: string;
};
export type LedgerEntry = {
  id: string;
  transactionId: string;
  lineId: string;
  account: string;
  amount: Money;
  createdAt: string;
};
export type SupportTicket = {
  id: string;
  ownerId: string;
  type: string;
  targetId?: string;
  status: string;
  reason: string;
  createdAt: string;
};
export type PricingPolicy = {
  version: string;
  commissionBps: number;
  creatorBps: number;
  returnHours: number;
  payoutHours: number;
  attributionDays: number;
  reservationMinutes: number;
  automaticPayout: boolean;
};
export type Bootstrap = {
  serviceFlags?: { payments: boolean; paymentProvider?: "opay" | "paystack" };
  demo: boolean;
  user: User | null;
  accounts: User[];
  now: string;
  policy: PricingPolicy;
  looks: Look[];
  creators: CreatorProfile[];
  products: Product[];
  vendors: Vendor[];
  saved: string[];
  collections: LookCollection[];
  addresses: DeliveryAddress[];
  savedSearches: string[];
  liked: string[];
  following: string[];
  blocked: string[];
  blockedProfiles: { id: string; name: string }[];
  bag: BagItem[];
  orders: Order[];
  requests: FitRequest[];
  offers: Offer[];
  disputes: Dispute[];
  notices: Notice[];
  rewards: Reward[];
  payouts: Payout[];
  audit: Audit[];
  ledger: LedgerEntry[];
  tickets: SupportTicket[];
  reviewItems: { id: string; image: string; caption: string; kind: string }[];
  flags: Record<string, boolean>;
  metrics?: {
    merchandise: Money;
    grossPlatform: Money;
    delivery: Money;
    refunds: Money;
    providerCosts: Money;
    netContribution: Money;
    paidOrders: number;
    stockGaps: number;
  };
};
export const money = (
  minor: Money,
  currency = accountingCurrency,
  locale = "en",
) => formatMoney(minor, currency, locale, true);
export const formatDate = (iso: string, locale = "en", timeZone = "UTC") =>
  new Date(iso).toLocaleString(locale, {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  });
export const available = (p: Product) =>
  p.variants.reduce((n, v) => n + v.stock - v.reserved, 0);
export function allocation(
  amount: Money,
  attributed: boolean,
  model: "commission" | "fixed" = "commission",
  vendorNet?: Money,
  commissionBps = 1000,
  creatorBps = 200,
) {
  if (!Number.isSafeInteger(amount) || amount < 0)
    throw new Error("Amount must be non-negative integer minor units");
  const vendor =
    model === "fixed"
      ? vendorNet
      : amount - Math.floor((amount * commissionBps) / 10000);
  if (
    vendor === undefined ||
    !Number.isSafeInteger(vendor) ||
    vendor < 0 ||
    vendor > amount
  )
    throw new Error("Invalid supplier agreement");
  const creator = attributed ? Math.floor((amount * creatorBps) / 10000) : 0;
  const platform = amount - vendor - creator;
  if (platform < 0) throw new Error("Reward exceeds authorised margin");
  return { vendor, creator, platform };
}
export function deliveryQuote(
  products: Pick<Product, "city" | "vendorId">[],
  city: City,
  mode = "consolidated",
) {
  if (!products.length) return 0;
  if (mode === "station") return 350000;
  const crossCity = products.some((p) => p.city !== city);
  if (mode === "split")
    return (
      350000 * new Set(products.map((p) => p.vendorId)).size +
      (crossCity ? 250000 : 0)
    );
  return crossCity ? 950000 : 650000;
}
export const featureFlags = {
  savedSearches: true,
  wardrobe: false,
  styling: false,
  plans: false,
  sponsorships: false,
  bulkProcurement: false,
  liveBilling: false,
  virtualTryOn: false,
};
