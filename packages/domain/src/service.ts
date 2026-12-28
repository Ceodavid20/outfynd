import {
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { Store, parse, json } from "./database";
import { seed, passwordHash } from "./seed";
import { planBasket } from "./planner";
import { sameRegion, type PersistedAIResult } from "./ai";
import {
  allocation,
  deliveryQuote,
  featureFlags,
  commandSchema,
  type Command,
  type CommandResult,
  type User,
  type Role,
  type Vendor,
  type Product,
  type Look,
  type LookCollection,
  type CreatorProfile,
  type BagItem,
  type Order,
  type OrderLine,
  type Snapshot,
  type Parcel,
  type FitRequest,
  type Offer,
  type Dispute,
  type PricingPolicy,
  type Bootstrap,
  type Notice,
  type Payout,
  type SupportTicket,
} from "./index";
import {
  identityAdapter,
  matchingAdapter,
  paymentAdapter,
  requireDemo,
} from "./adapters";
import { serviceReadiness } from "./services/config";
import {
  accountingCurrency,
  convertMinor,
  type ExchangeRate,
} from "./international";
import { checkoutQuoteSchema, type CheckoutQuoteInput } from "./contracts";
import type { BillingSnapshot, CheckoutQuote } from "./billing";
import {
  addressInputSchema,
  deliveryAddressText,
  type DeliveryAddress,
} from "./addresses";
type DataRow = { id: string; data: string; [key: string]: unknown };
type ProductRow = DataRow & {
  vendor_id: string;
  price: number;
  floor: number;
  version: number;
};
type VariantRow = {
  id: string;
  product_id: string;
  size: string;
  stock: number;
  reserved: number;
  sold: number;
};
export class DomainError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export const contactGuard = (value: string) => {
  if (
    /(?:https?:|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?\d[\s().-]*){8,}|whats\s*app|telegram|instagram|dm me|direct message|pay (?:me|direct|outside)|bank transfer|account number|scan.*qr|qr code)/i.test(
      value,
    )
  )
    throw new DomainError(
      "Keep commercial contact on outfynd. Remove contact details, links and payment requests.",
    );
};
export class Marketplace {
  constructor(
    public store = new Store(),
    public demo = process.env.OUTFYND_MODE === "demo",
  ) {
    if (demo) seed(store);
  }
  now() {
    const offset = Number(
      this.store.get<{ value: string }>(
        "SELECT value FROM settings WHERE key=?",
        "clockOffset",
      )?.value || 0,
    );
    return new Date(Date.now() + offset).toISOString();
  }
  later(hours: number) {
    return new Date(
      new Date(this.now()).getTime() + hours * 3600000,
    ).toISOString();
  }
  policy(): PricingPolicy {
    return parse(
      this.store.get<{ value: string }>(
        "SELECT value FROM settings WHERE key=?",
        "policy",
      )!.value,
    );
  }
  id(prefix: string) {
    return prefix + "-" + randomUUID().slice(0, 12);
  }
  fail(message: string, status = 400): never {
    throw new DomainError(message, status);
  }
  private deliveryAddresses(user: User | null): DeliveryAddress[] {
    if (!user || !["buyer", "creator"].includes(user.role)) return [];
    return this.store
      .all<{
        id: string;
        version: number;
        is_default: number;
        created_at: string;
        updated_at: string;
        data: string;
      }>(
        "SELECT * FROM delivery_addresses WHERE owner_id=? ORDER BY is_default DESC,created_at,id",
        user.id,
      )
      .map((row) => ({
        ...parse<DeliveryAddress>(row.data),
        id: row.id,
        version: row.version,
        isDefault: !!row.is_default,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
  }
  private deliveryAddress(user: User, id: string, version: number) {
    this.auth(user, ["buyer", "creator"]);
    const address = this.deliveryAddresses(user).find(
      (value) => value.id === id,
    );
    if (!address) this.fail("Saved address not found.", 404);
    if (address.version !== version)
      this.fail(
        "This saved address changed. Reload it before continuing.",
        409,
      );
    return address;
  }
  private checkoutAddress(user: User, id?: string, version?: number) {
    if (!!id !== (version !== undefined))
      this.fail("Choose a saved address and its current version.");
    return id ? this.deliveryAddress(user, id, version!) : undefined;
  }
  user(id: string): User {
    const row = this.store.get<DataRow>("SELECT * FROM users WHERE id=?", id);
    if (!row) this.fail("Account not found", 404);
    return { ...parse<User>(row.data), role: row.role as Role };
  }
  actor(token?: string, portal?: "shopper" | "seller"): User | null {
    if (!token) return null;
    const row = this.store.get<{ user_id: string }>(
      "SELECT user_id FROM sessions WHERE token=? AND expires_at>?" +
        (portal ? " AND portal=?" : ""),
      token,
      new Date().toISOString(),
      ...(portal ? [portal] : []),
    );
    return row ? this.user(row.user_id) : null;
  }
  session(userId: string) {
    const token = randomBytes(32).toString("hex");
    this.store.run(
      "INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,?)",
      token,
      userId,
      new Date(Date.now() + 86400000).toISOString(),
    );
    return token;
  }
  auth(user: User | null, roles?: Role[]): User {
    if (!user) this.fail("Sign in to keep your choices and continue.", 401);
    if (roles && !roles.includes(user.role))
      this.fail("This workspace is not available to this account.", 403);
    return user;
  }
  audit(actorId: string, action: string, targetId: string, detail = "") {
    this.store.run(
      "INSERT INTO audit VALUES(?,?,?,?,?,?)",
      this.id("audit"),
      actorId,
      action,
      targetId,
      detail,
      this.now(),
    );
  }
  notice(userId: string, title: string, detail: string, href = "/activity") {
    const id = this.id("notice");
    const n: Notice = { id, title, detail, href, createdAt: this.now() };
    this.store.run("INSERT INTO notices VALUES(?,?,?)", id, userId, json(n));
  }
  vendor(id: string): Vendor {
    const row = this.store.get<DataRow>("SELECT * FROM vendors WHERE id=?", id);
    if (!row) this.fail("Vendor not found", 404);
    return {
      ...parse<Vendor>(row.data),
      status: row.status as Vendor["status"],
    };
  }
  ownVendor(user: User, approved = true) {
    this.auth(user, ["vendor"]);
    const row = this.store.get<{ id: string }>(
      "SELECT id FROM vendors WHERE owner_id=?",
      user.id,
    );
    if (!row) this.fail("Complete your vendor application first.", 403);
    const v = this.vendor(row.id);
    if (approved && v.status !== "approved")
      this.fail(
        "Only approved vendors can list, quote or accept new orders.",
        403,
      );
    return v;
  }
  product(id: string): Product {
    const row = this.store.get<ProductRow>(
      "SELECT * FROM products WHERE id=?",
      id,
    );
    if (!row) this.fail("Product not found", 404);
    return {
      ...parse<Product>(row.data),
      id: row.id,
      price: row.price,
      floor: row.floor,
      version: row.version,
      variants: this.store
        .all<VariantRow>(
          "SELECT * FROM variants WHERE product_id=? ORDER BY rowid",
          id,
        )
        .map((v) => ({
          id: v.id,
          productId: v.product_id,
          size: v.size,
          stock: v.stock,
          reserved: v.reserved,
          sold: v.sold,
        })),
    };
  }
  inventory() {
    return this.store
      .all<{ id: string }>(
        "SELECT p.id FROM products p JOIN vendors v ON v.id=p.vendor_id WHERE v.status='approved' AND COALESCE(json_extract(p.data,'$.moderation'),'approved')='approved'",
      )
      .map((p) => this.product(p.id));
  }
  look(id: string): Look {
    const row = this.store.get<DataRow>(
      "SELECT * FROM looks WHERE id=? AND status='published'",
      id,
    );
    if (!row) this.fail("Look unavailable", 404);
    const look = parse<Look>(row.data);
    if (
      look.originalId &&
      !this.store.get(
        "SELECT id FROM looks WHERE id=? AND status='published'",
        look.originalId,
      )
    )
      this.fail("Look unavailable", 404);
    const items = this.store
      .all<{ product_id: string; x: number; y: number }>(
        "SELECT * FROM look_items WHERE look_id=?",
        id,
      )
      .map((r) => ({ productId: r.product_id, x: r.x, y: r.y }));
    return {
      ...look,
      items,
      total: items.reduce((n, i) => n + this.product(i.productId).price, 0),
    };
  }
  bag(userId: string): BagItem[] {
    return this.store
      .all<{
        id: string;
        variant_id: string;
        look_id: string;
        quantity: number;
        price: number;
        version: number;
        negotiated_price: number | null;
      }>("SELECT * FROM bag WHERE user_id=? ORDER BY rowid", userId)
      .map((b) => {
        const v = this.store.get<VariantRow>(
          "SELECT * FROM variants WHERE id=?",
          b.variant_id,
        )!;
        return {
          id: b.id,
          variantId: b.variant_id,
          productId: v.product_id,
          lookId: b.look_id || undefined,
          quantity: b.quantity,
          price: b.price,
          version: b.version,
          size: v.size,
          product: this.product(v.product_id),
          negotiatedPrice: b.negotiated_price ?? undefined,
        };
      });
  }
  line(id: string): OrderLine {
    const row = this.store.get<DataRow>(
      "SELECT * FROM order_lines WHERE id=?",
      id,
    );
    if (!row) this.fail("Order item not found", 404);
    return {
      ...parse<OrderLine>(row.data),
      status: String(row.status),
      deliveredAt: row.delivered_at ? String(row.delivered_at) : undefined,
      settledAt: row.settled_at ? String(row.settled_at) : undefined,
    };
  }
  order(id: string): Order {
    const row = this.store.get<DataRow>("SELECT * FROM orders WHERE id=?", id);
    if (!row) this.fail("Order not found", 404);
    const payment = this.store.get<{ payment_provider: string }>(
      "SELECT payment_provider FROM service_operations WHERE kind='payment' AND subject_id=?",
      id,
    );
    return {
      ...parse<Order>(row.data),
      ...(payment
        ? {
            paymentProvider:
              payment.payment_provider === "opay"
                ? ("opay-test" as const)
                : ("paystack-test" as const),
          }
        : {}),
      status: String(row.status),
      lines: this.store
        .all<{ id: string }>("SELECT id FROM order_lines WHERE order_id=?", id)
        .map((l) => this.line(l.id)),
      packages: this.store
        .all<DataRow>("SELECT * FROM packages WHERE order_id=?", id)
        .map((p) => ({
          ...parse<Parcel>(p.data),
          status: String(p.status),
          scans: this.store
            .all<{ id: string; kind: string; at: string; actor_id: string }>(
              "SELECT * FROM scans WHERE package_id=?",
              p.id,
            )
            .map((s) => ({
              id: s.id,
              kind: s.kind,
              at: s.at,
              actorId: s.actor_id,
            })),
        })),
    };
  }
  request(id: string): FitRequest {
    const row = this.store.get<DataRow>(
      "SELECT * FROM requests WHERE id=?",
      id,
    );
    if (!row) this.fail("Request not found", 404);
    return { ...parse<FitRequest>(row.data), status: String(row.status) };
  }
  offer(id: string): Offer {
    const row = this.store.get<DataRow>("SELECT * FROM offers WHERE id=?", id);
    if (!row) this.fail("Offer not found", 404);
    return { ...parse<Offer>(row.data), status: String(row.status) };
  }
  ownMedia(user: User, id: string, allowFixture = false) {
    if (this.demo && allowFixture && id.startsWith("demo:")) return;
    const m = this.store.get<{ owner_id: string }>(
      "SELECT owner_id FROM media WHERE id=?",
      id,
    );
    if (!m || m.owner_id !== user.id)
      this.fail("Use evidence uploaded by your own account.", 403);
  }
  canReadMedia(user: User | null, id: string) {
    const media = this.store.get<{ owner_id: string; purpose: string }>(
      "SELECT * FROM media WHERE id=?",
      id,
    );
    if (!media) return false;
    if (
      media.owner_id === user?.id ||
      (user && ["admin", "support"].includes(user.role))
    )
      return true;
    if (
      this.store.get(
        "SELECT id FROM looks WHERE status='published' AND json_extract(data,'$.image')=?",
        "/api/media/" + id,
      )
    )
      return true;
    if (
      this.store.get(
        "SELECT p.id FROM products p JOIN vendors v ON v.id=p.vendor_id WHERE v.status='approved' AND COALESCE(json_extract(p.data,'$.moderation'),'approved')='approved' AND json_extract(p.data,'$.image')=?",
        "/api/media/" + id,
      )
    )
      return true;
    if (!user) return false;
    if (
      this.store.get(
        "SELECT o.id FROM offers o JOIN requests r ON r.id=o.request_id WHERE r.buyer_id=? AND o.status NOT IN ('review','rejected') AND json_extract(o.data,'$.evidence')=?",
        user.id,
        id,
      )
    )
      return true;
    if (
      this.store.get(
        "SELECT l.id FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.buyer_id=? AND json_extract(l.data,'$.evidence')=?",
        user.id,
        id,
      )
    )
      return true;
    if (user.role === "vendor" && media.purpose.startsWith("region:")) {
      const v = this.ownVendor(user, false);
      return (
        v.status === "approved" &&
        !!this.store.get(
          "SELECT 1 FROM request_vendors WHERE request_id=? AND vendor_id=?",
          media.purpose.slice(7),
          v.id,
        )
      );
    }
    return false;
  }
  addBag(user: User, items: Extract<Command, { action: "addBag" }>["items"]) {
    this.auth(user, ["buyer", "creator"]);
    for (const item of items) {
      const v = this.store.get<VariantRow>(
        "SELECT * FROM variants WHERE id=?",
        item.variantId,
      );
      if (!v) this.fail("Select an available size for every piece.");
      const p = this.product(v.product_id);
      if (
        this.vendor(p.vendorId).status !== "approved" ||
        (p.moderation && p.moderation !== "approved")
      )
        this.fail(p.name + " is currently unavailable.");
      if (item.expectedPrice !== undefined && item.expectedPrice !== p.price)
        this.fail(
          "The price of " +
            p.name +
            " changed. Review the listing before adding it.",
          409,
        );
      if (item.quantity > v.stock - v.reserved)
        this.fail(p.name + " has insufficient stock.");
      if (
        item.lookId &&
        !this.look(item.lookId).items.some(
          (i) =>
            i.productId === p.id ||
            this.product(i.productId).identity === p.identity ||
            this.product(i.productId).category === p.category,
        )
      )
        this.fail("The source look does not include this garment category.");
      this.store.run(
        "INSERT INTO bag VALUES(?,?,?,?,?,?,?,NULL) ON CONFLICT(user_id,variant_id) DO UPDATE SET quantity=excluded.quantity,price=excluded.price,version=excluded.version,look_id=excluded.look_id,negotiated_price=NULL",
        this.id("bag"),
        user.id,
        v.id,
        item.lookId || null,
        item.quantity,
        p.price,
        p.version,
      );
      if (item.lookId)
        this.store.run(
          "INSERT OR REPLACE INTO social VALUES(?,'attribution',?,?)",
          user.id,
          item.lookId,
          this.now(),
        );
    }
  }
  ledger(
    transactionId: string,
    lineId: string,
    entries: Record<string, number>,
  ) {
    if (Object.values(entries).reduce((a, b) => a + b, 0) !== 0)
      this.fail("Unbalanced financial transaction", 500);
    for (const [account, amount] of Object.entries(entries))
      this.store.run(
        "INSERT OR IGNORE INTO ledger VALUES(?,?,?,?,?,?)",
        this.id("entry"),
        transactionId,
        lineId,
        account,
        amount,
        this.now(),
      );
  }
  release(order: Order, status: string) {
    for (const line of order.lines) {
      const r = this.store.get<{ status: string }>(
        "SELECT status FROM reservations WHERE line_id=?",
        line.id,
      );
      if (r?.status === "held") {
        this.store.run(
          "UPDATE variants SET reserved=reserved-? WHERE id=?",
          line.snapshot.quantity,
          line.snapshot.variantId,
        );
        this.store.run(
          "UPDATE reservations SET status='released' WHERE line_id=?",
          line.id,
        );
        this.store.run(
          "UPDATE order_lines SET status=? WHERE id=?",
          status,
          line.id,
        );
      }
    }
    this.store.run("UPDATE orders SET status=? WHERE id=?", status, order.id);
  }
  processJobs() {
    this.store.tx(() => this.jobs());
  }
  jobs() {
    for (const r of this.store.all<{ id: string }>(
      "SELECT id FROM orders WHERE status IN ('awaiting_payment','payment_failed','payment_pending') AND reservation_until<=?",
      this.now(),
    )) {
      const o = this.order(r.id);
      this.release(o, "expired");
      this.notice(
        o.buyerId,
        "Reservation expired",
        "Your bag is still here. Review stock and try checkout again.",
        "/bag",
      );
    }
    for (const r of this.store.all<{ id: string; buyer_id: string }>(
      "SELECT id,buyer_id FROM requests WHERE status IN ('open','review') AND expires_at<=?",
      this.now(),
    )) {
      this.store.run("UPDATE requests SET status='expired' WHERE id=?", r.id);
      this.notice(
        r.buyer_id,
        "Your fit request expired",
        "You can create another request with fresh sizes and timing.",
        "/requests",
      );
    }
    this.store.run(
      "UPDATE offers SET status='expired' WHERE status IN ('open','countered','review') AND expires_at<=?",
      this.now(),
    );
    for (const job of this.store.all<DataRow>(
      "SELECT * FROM jobs WHERE status='queued' AND run_at<=?",
      this.now(),
    )) {
      if (job.kind === "match") {
        const r = this.request(parse<{ id: string }>(job.data).id);
        if (r.status === "open") {
          r.matches = this.requestMatches(r);
          this.store.run(
            "UPDATE requests SET data=? WHERE id=?",
            json(r),
            r.id,
          );
          this.notice(
            r.buyerId!,
            "New inventory matches",
            r.matches.length + " catalogue options are ready to compare.",
            "/requests",
          );
        }
      }
      this.store.run("UPDATE jobs SET status='done' WHERE id=?", job.id);
    }
    const policy = this.policy();
    for (const row of this.store.all<{ id: string }>(
      "SELECT l.id FROM order_lines l WHERE l.status='delivered' AND l.settled_at IS NULL AND NOT EXISTS (SELECT 1 FROM disputes d WHERE d.line_id=l.id AND d.status IN ('open','appeal','exchange','replacement'))",
    )) {
      const l = this.line(row.id);
      const eligibleAt =
        new Date(l.deliveredAt!).getTime() +
        Math.max(
          l.snapshot.payoutHours ?? policy.payoutHours,
          l.snapshot.returnHours ?? policy.returnHours,
        ) *
          3600000;
      if (eligibleAt > new Date(this.now()).getTime()) continue;
      const payoutId = this.id("payout");
      const vendor = this.vendor(l.vendorId);
      this.store.run(
        "INSERT INTO payouts VALUES(?,?,?,?,?)",
        payoutId,
        vendor.ownerId,
        l.vendorPayable,
        "eligible",
        json({
          id: payoutId,
          userId: vendor.ownerId,
          amount: l.vendorPayable,
          status: "eligible",
          lineIds: [l.id],
          createdAt: this.now(),
        } satisfies Payout),
      );
      this.store.run("INSERT INTO payout_lines VALUES(?,?)", l.id, payoutId);
      this.store.run(
        "UPDATE order_lines SET settled_at=? WHERE id=?",
        this.now(),
        l.id,
      );
      this.store.run(
        "UPDATE rewards SET status='available' WHERE line_id=? AND status='pending'",
        l.id,
      );
      if (policy.automaticPayout) this.submitPayout(payoutId, "system");
      this.notice(
        vendor.ownerId,
        "Payout eligible",
        "The return window closed for " + l.snapshot.name + ".",
        "/workspace",
      );
    }
  }
  submitPayout(id: string, actorId: string) {
    const row = this.store.get<DataRow>("SELECT * FROM payouts WHERE id=?", id);
    if (!row || row.status !== "eligible")
      this.fail("Only an eligible payout can be submitted.");
    const p = parse<Payout>(row.data);
    const v = this.store.get<{ id: string }>(
      "SELECT id FROM vendors WHERE owner_id=?",
      p.userId,
    );
    if (
      v &&
      this.vendor(v.id).payoutStatus !== "Synthetic destination verified"
    )
      this.fail("Payout destination needs verification.");
    for (const lineId of p.lineIds) {
      const dispute = this.store.get(
        "SELECT id FROM disputes WHERE line_id=? AND status IN ('open','appeal','exchange','replacement')",
        lineId,
      );
      if (dispute) this.fail("A disputed line cannot be paid out.");
    }
    this.store.run("UPDATE payouts SET status='submitted' WHERE id=?", id);
    this.audit(
      actorId,
      "payout.submitted",
      id,
      "Local simulator; no bank transfer",
    );
  }
  bootstrap(user: User | null): Bootstrap {
    this.processJobs();
    const privileged = user && ["admin", "support"].includes(user.role);
    const ownV =
      user?.role === "vendor"
        ? this.store.get<{ id: string }>(
            "SELECT id FROM vendors WHERE owner_id=?",
            user.id,
          )
        : undefined;
    const blocked = user
      ? this.store
          .all<{ target_id: string }>(
            "SELECT target_id FROM social WHERE user_id=? AND kind='blocked'",
            user.id,
          )
          .map((x) => x.target_id)
      : [];
    const looks = this.store
      .all<{ id: string }>(
        "SELECT l.id FROM looks l WHERE l.status='published' AND (json_extract(l.data,'$.originalId') IS NULL OR EXISTS (SELECT 1 FROM looks original WHERE original.id=json_extract(l.data,'$.originalId') AND original.status='published'))",
      )
      .map((l) => this.look(l.id))
      .filter(
        (l) =>
          !blocked.includes(l.creatorId) &&
          !blocked.includes(l.postedById || l.creatorId),
      );
    const creators = this.store
      .all<DataRow>(
        "SELECT * FROM users WHERE role='creator' OR id IN (SELECT creator_id FROM looks WHERE status='published')",
      )
      .map((row) => this.user(row.id))
      .filter((creator) => !blocked.includes(creator.id))
      .map((creator) => {
        const originalLooks = looks.filter(
          (look) => look.creatorId === creator.id && !look.originalId,
        );
        const reposts = looks.filter(
          (look) => look.originalId && look.postedById === creator.id,
        );
        const lead = originalLooks[0] || reposts[0];
        return {
          id: creator.id,
          name: creator.name,
          city: creator.city,
          country: creator.country || "NG",
          bio: creator.bio || "",
          styles: [
            ...new Set(
              [...originalLooks, ...reposts].map((look) => look.style),
            ),
          ],
          lookCount: originalLooks.length,
          repostCount: reposts.length,
          followerCount: this.store.get<{ n: number }>(
            "SELECT COUNT(*) n FROM social WHERE kind='following' AND target_id=?",
            creator.id,
          )!.n,
          image: lead?.image,
          face: lead?.face,
        } satisfies CreatorProfile;
      });
    const products = this.inventory();
    if (ownV)
      for (const r of this.store.all<{ id: string }>(
        "SELECT id FROM products WHERE vendor_id=?",
        ownV.id,
      ))
        if (!products.some((p) => p.id === r.id))
          products.push(this.product(r.id));
    if (privileged)
      for (const p of this.store.all<{ id: string }>("SELECT id FROM products"))
        if (!products.some((product) => product.id === p.id))
          products.push(this.product(p.id));
    const publicProducts = products.map((p) =>
      user && (privileged || ownV?.id === p.vendorId)
        ? p
        : (({ floor: _floor, vendorNet: _net, ...rest }) => rest)(p),
    );
    const vendors = this.store
      .all<{ id: string }>("SELECT id FROM vendors")
      .map((v) => this.vendor(v.id))
      .filter(
        (v) => privileged || v.status === "approved" || v.ownerId === user?.id,
      )
      .map((v) =>
        privileged || v.ownerId === user?.id
          ? v
          : (({
              evidence: _e,
              challenge: _c,
              verification: _v,
              payoutStatus: _p,
              ...rest
            }) => ({
              ...rest,
              verification: "Approved demo vendor",
              challenge: "",
            }))(v),
      );
    const orderIds = user
      ? this.store
          .all<{ id: string }>("SELECT id FROM orders")
          .map((o) => this.order(o.id))
          .filter(
            (o) =>
              privileged ||
              o.buyerId === user.id ||
              (ownV && o.lines.some((l) => l.vendorId === ownV.id)) ||
              (["rider", "hub"].includes(user.role) &&
                ["paid", "delivered", "partially_refunded"].includes(
                  o.status,
                ) &&
                o.packages.some((p) =>
                  user.role === "rider"
                    ? p.assignedRiderId === user.id
                    : p.assignedHubId === user.id,
                )),
          )
      : [];
    const orders = orderIds.map((o) => {
      if (privileged) return o;
      if (o.buyerId === user?.id)
        return {
          ...o,
          lines: o.lines.map((l) => ({
            ...l,
            vendorPayable:
              l.snapshot.pricingModel === "fixed" ? 0 : l.vendorPayable,
            platform: l.snapshot.pricingModel === "fixed" ? 0 : l.platform,
            snapshot: { ...l.snapshot, vendorNet: undefined },
          })),
        };
      const packages = ownV
        ? o.packages.filter((p) => p.vendorId === ownV.id)
        : o.packages.filter((p) =>
            user?.role === "rider"
              ? p.assignedRiderId === user.id
              : p.assignedHubId === user?.id,
          );
      const lines = o.lines.filter((l) =>
        ownV
          ? l.vendorId === ownV.id
          : packages.some((p) => p.lines.includes(l.id)),
      );
      const subtotal = ownV ? lines.reduce((n, l) => n + l.amount, 0) : 0;
      return {
        ...o,
        address:
          user?.role === "rider" &&
          packages.some((p) => p.status === "dispatched")
            ? o.address
            : undefined,
        buyerId: "private",
        subtotal,
        total: subtotal,
        delivery: 0,
        lines,
        packages,
      };
    });
    const requests = user
      ? this.store
          .all<{ id: string }>("SELECT id FROM requests")
          .map((r) => this.request(r.id))
          .filter(
            (r) =>
              privileged ||
              r.buyerId === user.id ||
              (ownV &&
                this.store.get(
                  "SELECT 1 FROM request_vendors WHERE request_id=? AND vendor_id=?",
                  r.id,
                  ownV.id,
                ) &&
                this.vendor(ownV.id).status === "approved"),
          )
          .map((r) => {
            if (privileged || r.buyerId === user.id)
              return {
                ...r,
                plans:
                  r.status === "open"
                    ? planBasket(
                        r,
                        this.inventory(),
                        this.store
                          .all<{ id: string }>("SELECT id FROM vendors")
                          .map((v) => this.vendor(v.id)),
                        this.now(),
                      )
                    : [],
              };
            return {
              ...r,
              buyerId: undefined,
              budget: undefined,
              mediaId: undefined,
              aiAnalysisId: undefined,
              aiModel: undefined,
              regions: r.regions.map((region) => ({
                ...region,
                mediaId: region.mediaId,
              })),
              matches: [],
            };
          })
      : [];
    const offers = user
      ? this.store
          .all<{ id: string }>("SELECT id FROM offers")
          .map((o) => this.offer(o.id))
          .filter(
            (o) =>
              privileged ||
              (this.request(o.requestId).buyerId === user.id &&
                o.status !== "review") ||
              o.vendorId === ownV?.id,
          )
      : [];
    const social = (kind: string) =>
      user
        ? this.store
            .all<{ target_id: string }>(
              "SELECT target_id FROM social WHERE user_id=? AND kind=?",
              user.id,
              kind,
            )
            .map((s) => s.target_id)
        : [];
    const disputes = user
      ? this.store
          .all<DataRow>("SELECT * FROM disputes")
          .map((d) => ({ ...parse<Dispute>(d.data), status: String(d.status) }))
          .filter(
            (d) =>
              privileged ||
              d.buyerId === user.id ||
              this.line(d.lineId).vendorId === ownV?.id,
          )
      : [];
    const rewards = user
      ? this.store
          .all<{
            id: string;
            creator_id: string;
            line_id: string;
            amount: number;
            status: string;
          }>("SELECT * FROM rewards")
          .filter((r) => privileged || r.creator_id === user.id)
          .map((r) => ({
            id: r.id,
            creatorId: r.creator_id,
            lineId: r.line_id,
            amount: r.amount,
            status: r.status,
          }))
      : [];
    const payouts = user
      ? this.store
          .all<DataRow>("SELECT * FROM payouts")
          .map((p) => ({ ...parse<Payout>(p.data), status: String(p.status) }))
          .filter((p) => privileged || p.userId === user.id)
      : [];
    const tickets = user
      ? this.store
          .all<DataRow>("SELECT * FROM tickets")
          .map((t) => ({
            ...parse<SupportTicket>(t.data),
            status: String(t.status),
          }))
          .filter((t) => privileged || t.ownerId === user.id)
      : [];
    const ledger =
      user?.role === "admin"
        ? this.store
            .all<{
              id: string;
              transaction_id: string;
              line_id: string;
              account: string;
              amount: number;
              created_at: string;
            }>("SELECT * FROM ledger")
            .map((l) => ({
              id: l.id,
              transactionId: l.transaction_id,
              lineId: l.line_id,
              account: l.account,
              amount: l.amount,
              createdAt: l.created_at,
            }))
        : [];
    const sum = (account: string) =>
      -ledger
        .filter((l) => l.account === account)
        .reduce((n, l) => n + l.amount, 0);
    return {
      demo: this.demo,
      user,
      accounts: this.demo
        ? this.store
            .all<DataRow>(
              "SELECT * FROM users WHERE email LIKE '%@demo.outfynd.test'",
            )
            .map((r) => {
              const a = parse<User>(r.data);
              return { id: a.id, name: a.name, role: a.role, city: a.city };
            })
        : [],
      now: this.now(),
      policy: this.policy(),
      looks,
      creators,
      products: publicProducts,
      vendors,
      saved: social("saved"),
      addresses: this.deliveryAddresses(user),
      collections: user
        ? this.store
            .all<{
              id: string;
              name: string;
              created_at: string;
              updated_at: string;
            }>(
              "SELECT id,name,created_at,updated_at FROM collections WHERE owner_id=? ORDER BY created_at DESC,id",
              user.id,
            )
            .map(
              (row) =>
                ({
                  id: row.id,
                  name: row.name,
                  createdAt: row.created_at,
                  updatedAt: row.updated_at,
                  lookIds: this.store
                    .all<{ look_id: string }>(
                      "SELECT cl.look_id FROM collection_looks cl JOIN social s ON s.target_id=cl.look_id AND s.kind='saved' AND s.user_id=? WHERE cl.collection_id=? ORDER BY cl.added_at DESC,cl.look_id",
                      user.id,
                      row.id,
                    )
                    .map((item) => item.look_id)
                    .filter((id) => looks.some((look) => look.id === id)),
                }) satisfies LookCollection,
            )
        : [],
      savedSearches: social("search"),
      liked: social("liked"),
      following: social("following"),
      blocked,
      blockedProfiles: blocked.map((id) => ({ id, name: this.user(id).name })),
      bag: user
        ? this.bag(user.id).map((b) => ({
            ...b,
            product:
              publicProducts.find((p) => p.id === b.productId) ||
              (({ floor: _f, vendorNet: _net, ...p }) => p)(b.product),
          }))
        : [],
      orders,
      requests,
      offers,
      disputes,
      notices: user
        ? this.store
            .all<DataRow>(
              "SELECT * FROM notices WHERE user_id=? ORDER BY rowid DESC",
              user.id,
            )
            .map((n) => parse<Notice>(n.data))
        : [],
      rewards,
      payouts,
      audit:
        user?.role === "admin"
          ? this.store
              .all<{
                id: string;
                actor_id: string;
                action: string;
                target_id: string;
                detail: string;
                at: string;
              }>("SELECT * FROM audit ORDER BY rowid DESC LIMIT 200")
              .map((a) => ({
                id: a.id,
                actorId: a.actor_id,
                action: a.action,
                targetId: a.target_id,
                detail: a.detail,
                at: a.at,
              }))
          : [],
      ledger,
      tickets,
      reviewItems: privileged
        ? this.store
            .all<DataRow>("SELECT * FROM looks WHERE status='review'")
            .map((row) => {
              const look = parse<Look>(row.data);
              return {
                id: row.id,
                image: look.image,
                caption: look.caption,
                kind: "Original public post",
              };
            })
        : [],
      flags: featureFlags,
      metrics:
        user?.role === "admin"
          ? {
              merchandise: orderIds
                .filter((o) =>
                  ["paid", "delivered", "partially_refunded"].includes(
                    o.status,
                  ),
                )
                .reduce((n, o) => n + o.subtotal, 0),
              grossPlatform: sum("platform"),
              delivery: sum("delivery"),
              refunds: ledger
                .filter((l) => l.account === "payment" && l.amount < 0)
                .reduce((n, l) => n - l.amount, 0),
              providerCosts: 0,
              netContribution: sum("platform"),
              paidOrders: orderIds.filter((o) =>
                ["paid", "delivered", "partially_refunded"].includes(o.status),
              ).length,
              stockGaps: products.filter((p) =>
                p.variants.every((v) => v.stock === v.reserved),
              ).length,
            }
          : undefined,
    };
  }
  execute(actor: User | null, input: unknown): CommandResult {
    const parsed = commandSchema.safeParse(input);
    if (!parsed.success)
      this.fail(
        parsed.error.issues
          .map((i) => i.path.join(".") + ": " + i.message)
          .join("; "),
      );
    const c = parsed.data;
    if (!this.demo) requireDemo("live");
    return this.store.tx(() => this.command(actor, c));
  }
  command(
    actor: User | null,
    c: Command,
    providerOperationId?: string,
  ): CommandResult {
    if (c.action === "demoLogin") {
      if (!this.demo) this.fail("Demo role switching is disabled.", 403);
      const u = this.user(c.userId);
      return { session: this.session(u.id) };
    }
    if (c.action === "signIn") {
      const row = this.store.get<DataRow & { password: string }>(
        "SELECT * FROM users WHERE email=?",
        c.email.toLowerCase(),
      );
      const [salt, hash] = (
        row?.password || "invalid:" + Buffer.alloc(64).toString("hex")
      ).split(":");
      const supplied = scryptSync(c.password, salt, 64);
      if (!row || !timingSafeEqual(supplied, Buffer.from(hash, "hex")))
        this.fail("Email or password is incorrect.", 401);
      return { session: this.session(row.id) };
    }
    if (c.action === "signUp" || c.action === "sellerSignUp") {
      contactGuard(c.name);
      if (
        this.store.get(
          "SELECT id FROM users WHERE email=?",
          c.email.toLowerCase(),
        )
      )
        this.fail("Use sign in or recovery for this email.");
      const id = this.id("user");
      const u: User = {
        id,
        name: c.name,
        role: "buyer",
        city: c.city,
        country: c.country || "NG",
      };
      this.store.run(
        "INSERT INTO users VALUES(?,?,?,?,?)",
        id,
        c.email.toLowerCase(),
        passwordHash(c.password),
        "buyer",
        json(u),
      );
      if (c.action === "sellerSignUp")
        this.command(u, { action: "becomeVendor" });
      return { session: this.session(id) };
    }
    if (c.action === "recover") {
      const row = this.store.get<{ id: string }>(
        "SELECT id FROM users WHERE email=?",
        c.email.toLowerCase(),
      );
      if (!row)
        return {
          message: "If that account exists, recovery instructions are ready.",
        };
      const token = randomBytes(32).toString("hex");
      this.store.run(
        "INSERT INTO recovery VALUES(?,?,?,0)",
        token,
        row.id,
        this.later(0.25),
      );
      return {
        message: "Local recovery code created. Valid for 15 minutes.",
        ...(this.demo ? { recoveryToken: token } : {}),
      };
    }
    if (c.action === "resetPassword") {
      const row = this.store.get<{ user_id: string }>(
        "SELECT user_id FROM recovery WHERE id=? AND expires_at>? AND used=0",
        c.token,
        this.now(),
      );
      if (!row) this.fail("Recovery code is invalid or expired.");
      this.store.run(
        "UPDATE users SET password=? WHERE id=?",
        passwordHash(c.password),
        row.user_id,
      );
      this.store.run("UPDATE recovery SET used=1 WHERE id=?", c.token);
      this.store.run("DELETE FROM sessions WHERE user_id=?", row.user_id);
      return { message: "Password updated. Sign in to continue." };
    }
    const u = this.auth(actor);
    switch (c.action) {
      case "logout":
        this.store.run("DELETE FROM sessions WHERE user_id=?", u.id);
        return { logout: true };
      case "profile": {
        contactGuard(c.name + " " + c.preferences + " " + (c.bio || ""));
        const next = {
          ...u,
          name: c.name,
          city: c.city,
          country: c.country || u.country || "NG",
          measurements: c.measurements,
          preferences: c.preferences,
          bio: c.bio ?? u.bio,
        };
        this.store.run("UPDATE users SET data=? WHERE id=?", json(next), u.id);
        return { message: "Profile updated." };
      }
      case "saveAddress": {
        this.auth(u, ["buyer", "creator"]);
        if (!!c.id !== (c.version !== undefined))
          this.fail("Reload the address before editing it.");
        const old = c.id
          ? this.deliveryAddress(u, c.id, c.version!)
          : undefined;
        const addresses = this.deliveryAddresses(u);
        if (!old && addresses.length >= 10)
          this.fail(
            "You can save up to 10 delivery addresses. Remove one to add another.",
            409,
          );
        const id = old?.id || this.id("address");
        const fields = addressInputSchema.parse(c);
        if (c.makeDefault)
          this.store.run(
            "UPDATE delivery_addresses SET is_default=0 WHERE owner_id=?",
            u.id,
          );
        if (old) {
          this.store.run(
            "UPDATE delivery_addresses SET data=?,version=version+1,updated_at=?,is_default=? WHERE id=? AND owner_id=?",
            json(fields),
            this.now(),
            c.makeDefault || old.isDefault ? 1 : 0,
            id,
            u.id,
          );
        } else {
          this.store.run(
            "INSERT INTO delivery_addresses VALUES(?,?,?,?,?,?,?)",
            id,
            u.id,
            c.makeDefault || !addresses.length ? 1 : 0,
            1,
            this.now(),
            this.now(),
            json(fields),
          );
        }
        this.audit(u.id, old ? "address.updated" : "address.created", id);
        return {
          id,
          address: this.deliveryAddress(u, id, (old?.version || 0) + 1),
          message: "Delivery address saved.",
        };
      }
      case "defaultAddress": {
        const address = this.deliveryAddress(u, c.id, c.version);
        this.store.run(
          "UPDATE delivery_addresses SET is_default=0 WHERE owner_id=?",
          u.id,
        );
        this.store.run(
          "UPDATE delivery_addresses SET is_default=1 WHERE id=? AND owner_id=?",
          address.id,
          u.id,
        );
        this.audit(u.id, "address.default", address.id);
        return { message: "Default delivery address updated." };
      }
      case "deleteAddress": {
        const address = this.deliveryAddress(u, c.id, c.version);
        this.store.run(
          "DELETE FROM delivery_addresses WHERE id=? AND owner_id=?",
          address.id,
          u.id,
        );
        if (address.isDefault)
          this.store.run(
            "UPDATE delivery_addresses SET is_default=1 WHERE id=(SELECT id FROM delivery_addresses WHERE owner_id=? ORDER BY created_at,id LIMIT 1)",
            u.id,
          );
        this.audit(u.id, "address.deleted", address.id);
        return {
          message:
            "Delivery address removed. Existing orders keep their delivery details.",
        };
      }
      case "deleteAccount": {
        this.store.run(
          "UPDATE users SET data=? WHERE id=?",
          json({ ...u, deletionRequested: true }),
          u.id,
        );
        this.ticket(
          u,
          "Data deletion",
          "",
          "Account data deletion requested. Review statutory order retention before erasure.",
        );
        return { message: "Deletion request recorded for privacy review." };
      }
      case "becomeCreator": {
        this.auth(u, ["buyer"]);
        this.store.run(
          "UPDATE users SET role='creator',data=? WHERE id=?",
          json({ ...u, role: "creator" }),
          u.id,
        );
        this.audit(u.id, "creator.enabled", u.id);
        return { message: "Your creator profile is ready." };
      }
      case "becomeVendor": {
        this.auth(u, ["buyer", "creator"]);
        const id = this.id("vendor");
        const vendor: Vendor = {
          id,
          ownerId: u.id,
          name: u.name + " studio",
          city: u.city,
          country: u.country || "NG",
          status: "pending",
          tier: "New",
          completed: 0,
          kind: "Home seller",
          verification: "Awaiting consent and synthetic provider checks",
          challenge: "",
          payoutStatus: "Not verified",
        };
        this.store.run(
          "UPDATE users SET role='vendor',data=? WHERE id=?",
          json({ ...u, role: "vendor" }),
          u.id,
        );
        this.store.run(
          "INSERT INTO vendors VALUES(?,?,?,?)",
          id,
          u.id,
          "pending",
          json(vendor),
        );
        this.audit(u.id, "vendor.registration", id);
        return {
          id,
          message:
            "Vendor application created. Complete the guided verification steps.",
        };
      }
      case "vendorChallenge": {
        const v = this.ownVendor(u, false);
        const challenge = randomBytes(4).toString("hex").toUpperCase();
        this.store.run(
          "UPDATE vendors SET data=? WHERE id=?",
          json({ ...v, challenge, challengeExpiresAt: this.later(0.25) }),
          v.id,
        );
        return {
          message: "Fresh capture code created. It expires in 15 minutes.",
        };
      }
      case "social": {
        this.auth(u, ["buyer", "creator"]);
        if (["saved", "liked"].includes(c.kind)) this.look(c.targetId);
        if (["following", "blocked"].includes(c.kind)) this.user(c.targetId);
        if (c.kind === "following" && c.targetId === u.id)
          this.fail("You cannot follow your own profile.");
        if (
          c.kind === "following" &&
          this.store.get(
            "SELECT 1 FROM social WHERE user_id=? AND kind='blocked' AND target_id=?",
            u.id,
            c.targetId,
          )
        )
          this.fail("Unblock this creator before following.");
        if (c.kind === "blocked" && c.targetId === u.id)
          this.fail("You cannot block your own profile.");
        if (c.kind === "search") contactGuard(c.targetId);
        const old = this.store.get(
          "SELECT 1 FROM social WHERE user_id=? AND kind=? AND target_id=?",
          u.id,
          c.kind,
          c.targetId,
        );
        if (old)
          this.store.run(
            "DELETE FROM social WHERE user_id=? AND kind=? AND target_id=?",
            u.id,
            c.kind,
            c.targetId,
          );
        else
          this.store.run(
            "INSERT INTO social VALUES(?,?,?,?)",
            u.id,
            c.kind,
            c.targetId,
            this.now(),
          );
        if (c.kind === "blocked" && !old)
          this.store.run(
            "DELETE FROM social WHERE user_id=? AND kind='following' AND target_id=?",
            u.id,
            c.targetId,
          );
        return {};
      }
      case "createCollection":
      case "renameCollection": {
        this.auth(u, ["buyer", "creator"]);
        if (
          c.action === "renameCollection" &&
          !this.store.get(
            "SELECT id FROM collections WHERE id=? AND owner_id=?",
            c.id,
            u.id,
          )
        )
          this.fail("Collection not found.", 404);
        const name = c.name.normalize("NFKC").replace(/\s+/gu, " ").trim(),
          key = name.toLocaleLowerCase("en-NG");
        if (!name || name.length > 60)
          this.fail("Use a collection name with 1–60 characters.");
        const duplicate = this.store.get<{ id: string }>(
          "SELECT id FROM collections WHERE owner_id=? AND name_key=?",
          u.id,
          key,
        );
        if (
          duplicate &&
          (c.action === "createCollection" || duplicate.id !== c.id)
        )
          this.fail("You already have a collection with that name.", 409);
        if (c.action === "createCollection") {
          const count = this.store.get<{ n: number }>(
            "SELECT COUNT(*) n FROM collections WHERE owner_id=?",
            u.id,
          )!.n;
          if (count >= 50)
            this.fail(
              "You can keep up to 50 collections. Rename or remove one to make room.",
            );
          const id = this.id("collection");
          this.store.run(
            "INSERT INTO collections VALUES(?,?,?,?,?,?)",
            id,
            u.id,
            name,
            key,
            this.now(),
            this.now(),
          );
          return { id, message: "Private collection created." };
        }
        this.store.run(
          "UPDATE collections SET name=?,name_key=?,updated_at=? WHERE id=? AND owner_id=?",
          name,
          key,
          this.now(),
          c.id,
          u.id,
        );
        return { id: c.id, message: "Collection renamed." };
      }
      case "deleteCollection": {
        this.auth(u, ["buyer", "creator"]);
        if (
          !this.store.get(
            "SELECT id FROM collections WHERE id=? AND owner_id=?",
            c.id,
            u.id,
          )
        )
          this.fail("Collection not found.", 404);
        this.store.run(
          "DELETE FROM collections WHERE id=? AND owner_id=?",
          c.id,
          u.id,
        );
        return {
          message:
            "Collection deleted. Your saved looks are still in All saved.",
        };
      }
      case "collectLook": {
        this.auth(u, ["buyer", "creator"]);
        if (
          !this.store.get(
            "SELECT id FROM collections WHERE id=? AND owner_id=?",
            c.collectionId,
            u.id,
          )
        )
          this.fail("Collection not found.", 404);
        if (c.include) {
          const look = this.look(c.lookId);
          if (
            this.store.get(
              "SELECT 1 FROM social WHERE user_id=? AND kind='blocked' AND target_id=?",
              u.id,
              look.creatorId,
            )
          )
            this.fail("Unblock this creator before saving their look.");
          this.store.run(
            "INSERT OR IGNORE INTO social VALUES(?,'saved',?,?)",
            u.id,
            c.lookId,
            this.now(),
          );
          this.store.run(
            "INSERT OR IGNORE INTO collection_looks VALUES(?,?,?)",
            c.collectionId,
            c.lookId,
            this.now(),
          );
        } else
          this.store.run(
            "DELETE FROM collection_looks WHERE collection_id=? AND look_id=?",
            c.collectionId,
            c.lookId,
          );
        this.store.run(
          "UPDATE collections SET updated_at=? WHERE id=?",
          this.now(),
          c.collectionId,
        );
        return {};
      }
      case "postLook": {
        this.auth(u, ["creator"]);
        if (c.originalId)
          this.fail(
            "Use the attributed repost action to keep the original photo and tags intact.",
          );
        contactGuard(c.title + " " + c.caption);
        this.ownMedia(u, c.mediaId, true);
        c.items.forEach((i) => {
          const p = this.product(i.productId);
          if (p.moderation && p.moderation !== "approved")
            this.fail("Tag a reviewed product.");
          if (
            this.vendor(this.product(i.productId).vendorId).status !==
            "approved"
          )
            this.fail("Tag an approved product.");
        });
        const id = this.id("look");
        const l = {
          id,
          creatorId: u.id,
          creator: u.name,
          postedById: u.id,
          postedBy: u.name,
          city: u.city,
          country: u.country || "NG",
          style: c.style,
          title: c.title,
          caption: c.caption,
          image: c.mediaId.startsWith("demo:")
            ? "/images/" + c.mediaId.slice(5) + ".webp"
            : "/api/media/" + c.mediaId,
          face: [0.5, 0.1],
          tags: (
            c.title +
            " " +
            c.caption +
            " " +
            c.style +
            " " +
            u.city
          ).toLowerCase(),
          publishedAt: this.now(),
        };
        const status = c.mediaId.startsWith("demo:") ? "published" : "review";
        this.store.run(
          "INSERT INTO looks VALUES(?,?,?,?)",
          id,
          l.creatorId,
          status,
          json(l),
        );
        for (const i of c.items)
          this.store.run(
            "INSERT INTO look_items VALUES(?,?,?,?)",
            id,
            i.productId,
            i.x,
            i.y,
          );
        if (status === "review")
          this.ticket(
            u,
            "Report look",
            id,
            "New original post: review image for contact details, QR codes and payment solicitation before publication.",
          );
        this.audit(u.id, "look." + status, id);
        return {
          id,
          message:
            status === "review"
              ? "Your post is in the human moderation queue."
              : "Demo look published.",
        };
      }
      case "repostLook": {
        this.auth(u, ["creator"]);
        contactGuard(c.caption);
        const source = this.look(c.lookId),
          root = this.look(source.originalId || source.id);
        if (root.creatorId === u.id)
          this.fail("This is already your original look.");
        if (
          this.store.get(
            "SELECT 1 FROM social WHERE user_id=? AND kind='blocked' AND target_id IN (?,?,?)",
            u.id,
            root.creatorId,
            source.postedById || source.creatorId,
            root.postedById || root.creatorId,
          )
        )
          this.fail("Unblock this creator before reposting.");
        const prior = this.store.get<{ id: string }>(
          "SELECT id FROM looks WHERE status IN ('published','review') AND json_extract(data,'$.postedById')=? AND json_extract(data,'$.originalId')=?",
          u.id,
          root.id,
        );
        if (prior)
          return {
            id: prior.id,
            message: "This look is already in your reposts.",
          };
        const id = this.id("look"),
          repost = {
            ...root,
            id,
            originalId: root.id,
            postedById: u.id,
            postedBy: u.name,
            repostCaption: c.caption,
            publishedAt: this.now(),
          };
        this.store.run(
          "INSERT INTO looks VALUES(?,?,?,?)",
          id,
          root.creatorId,
          "published",
          json(repost),
        );
        for (const item of root.items)
          this.store.run(
            "INSERT INTO look_items VALUES(?,?,?,?)",
            id,
            item.productId,
            item.x,
            item.y,
          );
        this.audit(
          u.id,
          "look.reposted",
          id,
          "Original creator and catalogue tags retained; source " + root.id,
        );
        this.notice(
          root.creatorId,
          "Your look inspired a repost",
          u.name + " reposted your look with original credit.",
          "/creators/" + u.id,
        );
        return { id, message: "Reposted with original creator credit." };
      }
      case "addBag":
        this.addBag(u, c.items);
        return { message: "Added to your bag." };
      case "updateBag": {
        const b = this.bag(u.id).find((b) => b.id === c.id);
        if (!b) this.fail("Bag item not found", 404);
        if (c.quantity === 0) {
          this.store.run("DELETE FROM bag WHERE id=?", c.id);
          return {};
        }
        const variant = b.product.variants.find(
          (v) => v.id === (c.variantId || b.variantId),
        );
        if (!variant) this.fail("Choose a valid size.");
        if (c.quantity > variant.stock - variant.reserved)
          this.fail("Not enough units in that size.");
        if (
          variant.id !== b.variantId &&
          this.bag(u.id).some((i) => i.variantId === variant.id)
        )
          this.fail(
            "That size is already in your bag. Change its quantity instead.",
          );
        this.store.run(
          "UPDATE bag SET variant_id=?,quantity=?,negotiated_price=NULL WHERE id=?",
          variant.id,
          c.quantity,
          c.id,
        );
        return {};
      }
      case "approveBag": {
        for (const b of this.bag(u.id))
          this.store.run(
            "UPDATE bag SET price=?,version=?,negotiated_price=NULL WHERE id=?",
            b.product.price,
            b.product.version,
            b.id,
          );
        return {
          message:
            "Current prices approved. Review your total before ordering.",
        };
      }
      case "negotiateBag": {
        const bag = this.bag(u.id);
        if (!bag.length) this.fail("Add pieces to your bag first.");
        const before = bag.reduce(
          (n, b) => n + b.product.price * b.quantity,
          0,
        );
        const quotes = bag.map((b) => ({
          b,
          price:
            b.product.negotiationEnabled === false
              ? b.product.price
              : Math.max(
                  b.product.floor!,
                  b.product.price - Math.floor((b.product.price * 300) / 10000),
                ),
        }));
        const after = quotes.reduce((n, q) => n + q.price * q.b.quantity, 0);
        if (c.accept)
          for (const q of quotes)
            this.store.run(
              "UPDATE bag SET negotiated_price=?,price=?,version=? WHERE id=?",
              q.price,
              q.b.product.price,
              q.b.product.version,
              q.b.id,
            );
        this.audit(
          u.id,
          c.accept ? "negotiation.accepted" : "negotiation.quoted",
          u.id,
          "One bounded 3% demo round. Vendor floors enforced.",
        );
        return {
          quote: {
            before,
            after,
            savings: before - after,
            sharing:
              "You keep 100% of this reduction. Commission applies once to the revised merchandise total.",
          },
          message: c.accept ? "Revised prices accepted." : undefined,
        };
      }
      case "checkout":
        return this.checkout(u, c);
      case "payment":
        return this.payment(u, c);
      case "cancelOrder": {
        const o = this.order(c.orderId);
        if (o.buyerId !== u.id) this.fail("Order not found", 404);
        if (
          !["awaiting_payment", "payment_failed", "payment_pending"].includes(
            o.status,
          )
        )
          this.fail("Use a support request to cancel a paid order.");
        this.release(o, "cancelled");
        return { message: "Order cancelled and stock released." };
      }
      case "unavailableLine": {
        const v = this.ownVendor(u, false),
          line = this.line(c.lineId);
        if (line.vendorId !== v.id) this.fail("Order item not found", 404);
        if (!["paid", "ready"].includes(line.status))
          this.fail(
            "Only an uncollected paid piece can be reported unavailable.",
          );
        const parcel = this.order(line.orderId).packages.find(
          (p) => p.vendorId === v.id,
        )!;
        if (!["awaiting_vendor", "ready"].includes(parcel.status))
          this.fail(
            "This parcel is already in delivery. Use platform support.",
          );
        this.store.run(
          "UPDATE order_lines SET status='unavailable' WHERE id=?",
          line.id,
        );
        this.store.run(
          "UPDATE packages SET status='awaiting_buyer' WHERE id=?",
          parcel.id,
        );
        this.notice(
          this.order(line.orderId).buyerId,
          "A piece needs your decision",
          line.snapshot.name +
            " is unavailable. Choose partial fulfilment and refund; no substitute is selected.",
          "/orders/" + line.orderId,
        );
        this.audit(u.id, "item.unavailable", line.id);
        return {
          message: "Buyer approval requested. Other sellers’ pieces continue.",
        };
      }
      case "approvePartial": {
        const line = this.line(c.lineId),
          order = this.order(line.orderId);
        if (order.buyerId !== u.id) this.fail("Order item not found", 404);
        if (line.status === "refunded")
          return { message: "This piece was already refunded." };
        if (line.status !== "unavailable")
          this.fail("This piece has no pending partial-fulfilment decision.");
        const owner = this.vendor(line.vendorId).ownerId;
        this.ledger("refund-" + line.id, line.id, {
          payment: -line.amount,
          ["vendor:" + owner]: line.vendorPayable,
          ...(line.snapshot.creatorId
            ? { ["creator:" + line.snapshot.creatorId]: line.reward }
            : {}),
          platform: line.platform,
        });
        this.store.run(
          "UPDATE order_lines SET status='refunded' WHERE id=?",
          line.id,
        );
        this.store.run(
          "UPDATE rewards SET status='reversed' WHERE line_id=?",
          line.id,
        );
        const parcel = order.packages.find(
          (p) => p.vendorId === line.vendorId,
        )!;
        const remaining = order.lines.filter(
          (l) =>
            l.vendorId === line.vendorId &&
            l.id !== line.id &&
            l.status !== "refunded",
        );
        const next = { ...parcel, lines: remaining.map((l) => l.id) };
        this.store.run(
          "UPDATE packages SET status=?,data=? WHERE id=?",
          remaining.length
            ? remaining.every((l) => l.status === "ready")
              ? "ready"
              : "awaiting_vendor"
            : "cancelled",
          json(next),
          parcel.id,
        );
        const allRefunded = order.lines.every(
          (l) => l.id === line.id || l.status === "refunded",
        );
        if (allRefunded)
          this.ledger("delivery-refund-" + order.id, order.id, {
            payment: -order.delivery,
            delivery: order.delivery,
          });
        this.store.run(
          "UPDATE orders SET status=? WHERE id=?",
          allRefunded ? "refunded" : "partially_refunded",
          order.id,
        );
        this.audit(
          u.id,
          "partial.approved",
          line.id,
          "Merchandise refunded; quoted delivery retained for the remaining basket.",
        );
        return {
          message:
            "Affected merchandise refunded. The rest of your order continues.",
        };
      }
      case "createRequest": {
        this.auth(u, ["buyer", "creator"]);
        if (!c.mediaId && !c.fixture)
          this.fail("Upload a private photo or choose an offline fixture.");
        if (c.mediaId) this.ownMedia(u, c.mediaId);
        let aiModel: string | undefined;
        if (c.aiAnalysisId) {
          const analysis = this.store.get<{
            input: string;
            result: string;
            status: string;
          }>(
            "SELECT input,result,status FROM ai_analyses WHERE id=? AND owner_id=?",
            c.aiAnalysisId,
            u.id,
          );
          if (!analysis || analysis.status !== "completed")
            this.fail("Use a completed photo analysis from your own account.");
          const source = parse<{ mediaId?: string; fixture?: string }>(
            analysis.input,
          );
          if (source.mediaId !== c.mediaId || source.fixture !== c.fixture)
            this.fail(
              "The AI analysis belongs to a different reference photo.",
            );
          aiModel = parse<PersistedAIResult>(analysis.result).embeddingModel;
        }
        c.regions.forEach((r) =>
          contactGuard(r.category + " " + r.colour + " " + r.size),
        );
        if (c.deadline <= this.now()) this.fail("Choose a future deadline.");
        const id = this.id("request");
        const r: FitRequest = {
          ...c,
          country: c.country || u.country || "NG",
          id,
          buyerId: u.id,
          status: c.mediaId ? "review" : "open",
          expiresAt: c.deadline,
          createdAt: this.now(),
          matches: [],
          aiModel,
        };
        delete (r as unknown as Record<string, unknown>).action;
        r.matches = this.requestMatches(r);
        this.store.run(
          "INSERT INTO requests VALUES(?,?,?,?,?)",
          id,
          u.id,
          r.status,
          r.expiresAt,
          json(r),
        );
        for (const v of r.status === "open"
          ? this.store.all<{ id: string }>(
              "SELECT id FROM vendors WHERE status='approved'",
            )
          : []) {
          const products = this.inventory().filter(
            (p) => p.vendorId === v.id && (p.country || "NG") === r.country,
          );
          if (
            products.some((p) =>
              c.regions.some((r) => r.category === p.category),
            )
          ) {
            this.store.run("INSERT INTO request_vendors VALUES(?,?)", id, v.id);
            this.notice(
              this.vendor(v.id).ownerId,
              "A new private fit request",
              "Review only the requested garment regions and variants.",
              "/workspace",
            );
          }
        }
        this.store.run(
          "INSERT INTO jobs VALUES(?,?,?,?,?)",
          this.id("job"),
          "match",
          this.later(0.001),
          "queued",
          json({ id }),
        );
        this.audit(
          u.id,
          "request.created",
          id,
          "Private image; budget and identity hidden from vendors",
        );
        if (r.status === "review")
          this.ticket(
            u,
            "Request privacy review",
            r.id,
            "Review photo and garment regions for contact details, QR codes and payment solicitation before sharing any region with vendors.",
          );
        return {
          id,
          message: "Private request created. Inventory matches are ready.",
        };
      }
      case "cancelRequest": {
        const r = this.request(c.id);
        if (r.buyerId !== u.id) this.fail("Request not found", 404);
        this.store.run(
          "UPDATE requests SET status='cancelled' WHERE id=?",
          c.id,
        );
        this.store.run(
          "UPDATE offers SET status='expired' WHERE request_id=? AND status IN ('open','countered')",
          c.id,
        );
        return {};
      }
      case "addRequestPlan": {
        const r = this.request(c.id);
        if (r.buyerId !== u.id) this.fail("Request not found", 404);
        if (r.status !== "open" || r.expiresAt <= this.now())
          this.fail("This request has closed.");
        if (!c.confirm)
          this.fail(
            "Confirm every exact size, colour and quantity in this basket.",
          );
        const plan = planBasket(
          r,
          this.inventory(),
          this.store
            .all<{ id: string }>("SELECT id FROM vendors")
            .map((v) => this.vendor(v.id)),
          this.now(),
        ).find((p) => p.key === c.key);
        if (!plan)
          this.fail(
            "A complete basket is not available within these sizes, timing and budget. Review your request.",
          );
        const merged = new Map<string, number>();
        for (const item of plan.items)
          merged.set(
            item.variantId,
            (merged.get(item.variantId) || 0) + item.quantity,
          );
        this.addBag(
          u,
          [...merged.entries()].map(([variantId, quantity]) => ({
            variantId,
            quantity,
          })),
        );
        this.audit(
          u.id,
          "request.basket.selected",
          r.id,
          c.key + "; explicit variant confirmation",
        );
        return {
          message:
            "Confirmed basket added. Delivery is requoted at order review.",
        };
      }
      case "onboardVendor": {
        const v = this.ownVendor(u, false);
        contactGuard(c.name);
        if (c.challenge !== v.challenge)
          this.fail("The capture code does not match your application.");
        if (!v.challengeExpiresAt || v.challengeExpiresAt <= this.now())
          this.fail(
            "Generate a fresh capture code. Each code expires in 15 minutes.",
          );
        this.ownMedia(u, c.evidence, true);
        const result = identityAdapter.verify(c.consent, c.evidence);
        const next = {
          ...v,
          name: c.name,
          city: c.city,
          country: c.country || v.country || "NG",
          kind: c.kind,
          evidence: c.evidence,
          status: "pending",
          verification:
            result.outcome === "passed"
              ? "Synthetic checks passed; awaiting human review"
              : "Needs review",
          payoutStatus: "Synthetic destination verified",
        };
        this.store.run(
          "UPDATE vendors SET status='pending',data=? WHERE id=?",
          json(next),
          v.id,
        );
        this.audit(
          u.id,
          "vendor.application",
          v.id,
          "Consented synthetic identity reference only; no identity number or biometric stored",
        );
        return { message: "Application submitted for human review." };
      }
      case "reviewVendor": {
        this.auth(u, ["admin"]);
        const v = this.vendor(c.id);
        if (
          c.decision === "approved" &&
          (!v.evidence || !v.verification.includes("passed"))
        )
          this.fail(
            "Consent, evidence and verification checks are required before approval.",
          );
        this.store.run(
          "UPDATE vendors SET status=?,data=? WHERE id=?",
          c.decision,
          json({ ...v, status: c.decision, reason: c.reason }),
          v.id,
        );
        this.refreshEligibility();
        this.audit(u.id, "vendor." + c.decision, v.id, c.reason);
        this.notice(
          v.ownerId,
          "Application " + c.decision,
          c.reason,
          "/workspace",
        );
        return {};
      }
      case "listProduct": {
        const v = this.ownVendor(u);
        contactGuard(
          [
            c.name,
            c.chart,
            c.identity,
            c.colour,
            c.sizeSystem,
            ...c.variants.map((v) => v.size),
          ].join(" "),
        );
        if (c.floor > c.price)
          this.fail("The authorised minimum cannot exceed the retail price.");
        if (
          c.pricingModel === "fixed" &&
          (!c.vendorNet ||
            c.vendorNet +
              Math.floor((c.floor * this.policy().creatorBps) / 10000) >
              c.floor)
        )
          this.fail(
            "The fixed retail floor must cover the agreed supplier net and any creator reward.",
          );
        if (new Set(c.variants.map((v) => v.size)).size !== c.variants.length)
          this.fail("Each size must be unique.");
        this.ownMedia(u, c.mediaId, true);
        const id = this.id("product");
        const p = {
          id,
          vendorId: v.id,
          name: c.name,
          category: c.category,
          colour: c.colour,
          image: c.mediaId.startsWith("demo:")
            ? "/images/" + c.mediaId.slice(5) + ".webp"
            : "/api/media/" + c.mediaId,
          imageKind: c.mediaId.startsWith("demo:")
            ? "demo reference"
            : "vendor evidence",
          condition: "New",
          city: v.city,
          country: v.country || "NG",
          currency: "NGN",
          prepHours: c.prepHours,
          chart: c.chart,
          sizeSystem: c.sizeSystem,
          identity: c.identity,
          pricingModel: c.pricingModel || "commission",
          vendorNet: c.pricingModel === "fixed" ? c.vendorNet : undefined,
          negotiationEnabled: c.negotiationEnabled ?? false,
          moderation: c.mediaId.startsWith("demo:") ? "approved" : "review",
        };
        this.store.run(
          "INSERT INTO products VALUES(?,?,?,?,?,?)",
          id,
          v.id,
          c.price,
          c.floor,
          1,
          json(p),
        );
        c.variants.forEach((a, i) =>
          this.store.run(
            "INSERT INTO variants VALUES(?,?,?,?,?,?)",
            id + "-v" + (i + 1),
            id,
            a.size,
            a.stock,
            0,
            0,
          ),
        );
        this.refreshEligibility();
        if (p.moderation === "review")
          this.ticket(
            u,
            "Listing review",
            id,
            "Review actual product and size-label photo for contact details, QR codes, evidence quality and payment solicitation before publication.",
          );
        this.audit(u.id, "inventory.created", id);
        return { id, message: "Variant inventory created." };
      }
      case "stock": {
        const v = this.ownVendor(u);
        const variant = this.store.get<VariantRow>(
          "SELECT * FROM variants WHERE id=?",
          c.variantId,
        );
        if (!variant || this.product(variant.product_id).vendorId !== v.id)
          this.fail("Variant not found", 404);
        if (c.stock < variant.reserved)
          this.fail("Reserved stock cannot be removed.");
        const p = this.product(variant.product_id);
        this.store.run(
          "UPDATE variants SET stock=? WHERE id=?",
          c.stock,
          variant.id,
        );
        if (c.price) {
          if (c.price < p.floor!)
            this.fail("Price cannot go below the authorised minimum.");
          this.store.run(
            "UPDATE products SET price=?,version=version+1 WHERE id=?",
            c.price,
            p.id,
          );
        }
        if (c.stock > variant.stock) {
          const interested = this.store
            .all<{ user_id: string; kind: string; target_id: string }>(
              "SELECT user_id,kind,target_id FROM social WHERE kind IN ('saved','search')",
            )
            .filter((s) =>
              s.kind === "saved"
                ? !!this.store.get(
                    "SELECT 1 FROM look_items WHERE look_id=? AND product_id=?",
                    s.target_id,
                    p.id,
                  )
                : s.target_id
                    .toLowerCase()
                    .trim()
                    .split(/\s+/)
                    .every((term) =>
                      (
                        p.name +
                        " " +
                        p.category +
                        " " +
                        p.colour +
                        " " +
                        p.city
                      )
                        .toLowerCase()
                        .includes(term),
                    ),
            );
          for (const userId of new Set(interested.map((s) => s.user_id)))
            this.notice(
              userId,
              "Back in stock",
              p.name + " · " + variant.size,
              "/explore",
            );
        }
        this.audit(u.id, "inventory.updated", p.id);
        return { message: "Stock and price updated." };
      }
      case "offer":
        return this.makeOffer(u, c);
      case "counterOffer": {
        const o = this.offer(c.id),
          r = this.request(o.requestId),
          p = this.product(o.productId);
        if (r.buyerId !== u.id) this.fail("Offer not found", 404);
        if (
          r.status !== "open" ||
          o.expiresAt <= this.now() ||
          !["open", "countered"].includes(o.status)
        )
          this.fail("This offer is no longer available.");
        if (o.rounds >= 3) this.fail("The three-round limit has been reached.");
        if (c.price < p.floor!)
          this.fail(
            "That counteroffer is below the vendor’s authorised minimum.",
          );
        const next = {
          ...o,
          counterPrice: c.price,
          rounds: o.rounds + 1,
          status: "countered",
        };
        this.store.run(
          "UPDATE offers SET status='countered',data=? WHERE id=?",
          json(next),
          o.id,
        );
        this.audit(
          u.id,
          "offer.countered",
          o.id,
          "Vendor floor validated; buyer ceiling remains private",
        );
        this.notice(
          this.vendor(o.vendorId).ownerId,
          "Structured counteroffer",
          "Review the requested price in your workspace.",
          "/workspace",
        );
        return {};
      }
      case "offerDecision": {
        const o = this.offer(c.id),
          r = this.request(o.requestId);
        if (
          o.expiresAt <= this.now() ||
          r.status !== "open" ||
          !["open", "countered"].includes(o.status)
        )
          this.fail("This offer is no longer available.");
        if (c.decision === "accept-counter") {
          const v = this.ownVendor(u);
          if (v.id !== o.vendorId) this.fail("Offer not found", 404);
          if (!o.counterPrice) this.fail("There is no counteroffer to accept.");
          if (o.counterPrice < this.product(o.productId).floor!)
            this.fail("Counteroffer no longer meets the authorised minimum.");
          this.store.run(
            "UPDATE offers SET status='open',data=? WHERE id=?",
            json({
              ...o,
              price: o.counterPrice,
              counterPrice: undefined,
              status: "open",
            }),
            o.id,
          );
          this.notice(
            r.buyerId!,
            "Counteroffer accepted",
            "Review the revised offer before adding it to your bag.",
            "/requests",
          );
          return {};
        }
        if (r.buyerId !== u.id) this.fail("Offer not found", 404);
        if (c.decision === "evidence") {
          this.ticket(
            u,
            "Product evidence",
            o.id,
            "Please provide fresh evidence of the garment and exact size label.",
          );
          this.notice(
            this.vendor(o.vendorId).ownerId,
            "Product evidence requested",
            "Provide fresh evidence through a new structured offer.",
            "/workspace",
          );
          return { message: "Evidence request sent through outfynd." };
        }
        if (c.decision === "reject") {
          this.store.run(
            "UPDATE offers SET status='rejected' WHERE id=?",
            o.id,
          );
          return {};
        }
        if (o.kind === "Can source" || o.kind === "Can recreate")
          this.fail(
            "Sourcing and tailoring offers need confirmed stock and an agreed lead-time review before payment. Request product evidence.",
          );
        this.addBag(u, [{ variantId: o.variantId, quantity: o.quantity }]);
        this.store.run(
          "UPDATE bag SET negotiated_price=? WHERE user_id=? AND variant_id=?",
          o.price,
          u.id,
          o.variantId,
        );
        this.store.run("UPDATE offers SET status='accepted' WHERE id=?", o.id);
        return { message: "Accepted offer added to your bag." };
      }
      case "fulfil": {
        const v = this.ownVendor(u);
        const l = this.line(c.lineId),
          o = this.order(l.orderId);
        if (l.vendorId !== v.id) this.fail("Order item not found", 404);
        if (
          !["paid", "partially_refunded"].includes(o.status) ||
          !["paid", "ready"].includes(l.status)
        )
          this.fail("Only paid, uncollected pieces can be prepared.");
        if (!c.variantConfirmed)
          this.fail("Confirm the exact ordered size, colour and product.");
        this.ownMedia(u, c.evidence, true);
        this.store.run(
          "UPDATE order_lines SET status='ready',data=? WHERE id=?",
          json({ ...l, evidence: c.evidence, variantConfirmed: true }),
          l.id,
        );
        if (
          o.lines
            .filter((a) => a.vendorId === v.id && a.status !== "refunded")
            .every((a) => a.id === l.id || a.status === "ready")
        )
          this.store.run(
            "UPDATE packages SET status='ready' WHERE order_id=? AND vendor_id=?",
            o.id,
            v.id,
          );
        this.audit(
          u.id,
          "variant.confirmed",
          l.id,
          l.snapshot.size + " · " + l.snapshot.colour,
        );
        return {
          message: "Exact variant confirmed. Fulfilment evidence saved.",
        };
      }
      case "scan":
        return this.scan(u, c);
      case "receive": {
        const o = this.order(c.orderId);
        if (o.buyerId !== u.id) this.fail("Order not found", 404);
        if (o.status === "delivered")
          return { message: "Delivery already acknowledged." };
        if (c.code !== o.id.slice(-6).toUpperCase())
          this.fail("Receipt code does not match.");
        if (
          o.packages.some(
            (p) => !["dispatched", "cancelled"].includes(p.status),
          )
        )
          this.fail(
            "All included packages must be dispatched before receipt confirmation.",
          );
        for (const l of o.lines)
          if (!["refunded", "delivered"].includes(l.status))
            this.store.run(
              "UPDATE order_lines SET status='delivered',delivered_at=? WHERE id=?",
              this.now(),
              l.id,
            );
        this.store.run(
          "UPDATE packages SET status='delivered' WHERE order_id=? AND status='dispatched'",
          o.id,
        );
        this.store.run("UPDATE orders SET status='delivered' WHERE id=?", o.id);
        this.audit(
          u.id,
          "delivery.received",
          o.id,
          "Receipt only; item disputes remain available",
        );
        return {
          message: "Receipt confirmed. You can still report an item issue.",
        };
      }
      case "dispute": {
        const l = this.line(c.lineId),
          o = this.order(l.orderId);
        if (o.buyerId !== u.id) this.fail("Order item not found", 404);
        if (l.status !== "delivered")
          this.fail("An item must be delivered before opening a return.");
        if (
          new Date(l.deliveredAt!).getTime() +
            (l.snapshot.returnHours ?? this.policy().returnHours) * 3600000 <
          new Date(this.now()).getTime()
        )
          this.fail(
            "The demo return window closed. Contact support for an exceptional claim.",
          );
        if (this.store.get("SELECT id FROM disputes WHERE line_id=?", l.id))
          this.fail("A case already exists for this line.");
        const id = this.id("case");
        const d: Dispute = {
          id,
          orderId: o.id,
          lineId: l.id,
          buyerId: u.id,
          kind: c.kind,
          status: "open",
          evidence: c.evidence,
          createdAt: this.now(),
          history: [
            { action: "Opened · " + c.kind, at: this.now(), actorId: u.id },
          ],
        };
        this.store.run(
          "INSERT INTO disputes VALUES(?,?,?,?,?,?)",
          id,
          o.id,
          l.id,
          u.id,
          "open",
          json(d),
        );
        this.store.run(
          "UPDATE payouts SET status='held' WHERE id IN (SELECT payout_id FROM payout_lines WHERE line_id=?) AND status IN ('eligible','submitted')",
          l.id,
        );
        this.audit(
          u.id,
          "dispute.opened",
          id,
          c.kind === "Fit exchange"
            ? "Correct supplied size; buyer-paid exchange logistics policy, no vendor-fraud classification"
            : "Potential vendor fault; compare saved size and measurements with label evidence",
        );
        return { id, message: "Only this piece is held for review." };
      }
      case "resolveDispute":
        return this.resolveDispute(u, c);
      case "advanceClock": {
        this.auth(u, ["admin"]);
        if (!this.demo) this.fail("The test clock is unavailable.", 403);
        const offset = Number(
          this.store.get<{ value: string }>(
            "SELECT value FROM settings WHERE key=?",
            "clockOffset",
          )!.value,
        );
        this.store.run(
          "UPDATE settings SET value=? WHERE key=?",
          String(offset + c.hours * 3600000),
          "clockOffset",
        );
        this.jobs();
        this.audit(u.id, "clock.advanced", "clock", c.hours + " hours");
        return { message: "Test clock advanced and due jobs processed." };
      }
      case "payout": {
        this.auth(u, ["admin"]);
        const external = this.store.get<{ id: string }>(
          "SELECT id FROM service_operations WHERE kind='payout' AND subject_id=?",
          c.id,
        );
        if (external && external.id !== providerOperationId)
          this.fail(
            "This payout is managed by its provider. Reconcile the provider transfer instead of using the simulator.",
            409,
          );
        const p = this.store.get<DataRow>(
          "SELECT * FROM payouts WHERE id=?",
          c.id,
        );
        if (!p) this.fail("Payout not found", 404);
        if (c.decision === "submit") this.submitPayout(c.id, u.id);
        else if (c.decision === "confirm") {
          if (p.status !== "submitted")
            this.fail("Submit the payout before bank confirmation.");
          const pay = parse<Payout>(p.data);
          for (const lineId of pay.lineIds) {
            const line = this.line(lineId);
            if (
              this.store.get(
                "SELECT id FROM disputes WHERE line_id=? AND status IN ('open','appeal','exchange','replacement')",
                lineId,
              )
            )
              this.fail("This payout is held for a dispute.");
            this.ledger("payout-" + c.id, lineId, {
              ["vendor:" + pay.userId]: pay.amount,
              bank: -pay.amount,
            });
            const v = this.vendor(line.vendorId);
            const completed = v.completed + 1;
            const tier =
              completed >= 200
                ? "Elite"
                : completed >= 50
                  ? "Trusted"
                  : completed >= 10
                    ? "Established"
                    : "New";
            this.store.run(
              "UPDATE vendors SET data=? WHERE id=?",
              json({ ...v, completed, tier }),
              v.id,
            );
          }
          this.store.run(
            "UPDATE payouts SET status='bank_confirmed' WHERE id=?",
            c.id,
          );
        } else {
          if (p.status === "bank_confirmed")
            this.fail(
              "A confirmed transfer requires reconciliation, not cancellation.",
            );
          this.store.run(
            "UPDATE payouts SET status='cancelled' WHERE id=?",
            c.id,
          );
        }
        this.audit(
          u.id,
          "payout." + c.decision,
          c.id,
          providerOperationId
            ? "Paystack test transfer confirmed by server verification"
            : "Simulated transfer",
        );
        return {};
      }
      case "withdrawReward": {
        this.auth(u, ["creator"]);
        const rewards = this.store.all<{
          id: string;
          line_id: string;
          amount: number;
        }>(
          "SELECT * FROM rewards WHERE creator_id=? AND status='available'",
          u.id,
        );
        if (!rewards.length) this.fail("No available rewards yet.");
        for (const r of rewards) {
          this.ledger("reward-payout-" + r.id, r.line_id, {
            ["creator:" + u.id]: r.amount,
            bank: -r.amount,
          });
          this.store.run("UPDATE rewards SET status='paid' WHERE id=?", r.id);
        }
        this.audit(u.id, "creator.withdrawal", u.id, "Simulated only");
        return { message: "Demo reward withdrawal recorded." };
      }
      case "noticeRead":
        for (const row of this.store.all<DataRow>(
          "SELECT * FROM notices WHERE user_id=?",
          u.id,
        ))
          this.store.run(
            "UPDATE notices SET data=? WHERE id=?",
            json({ ...parse<Notice>(row.data), read: true }),
            row.id,
          );
        return {};
      case "ticket": {
        contactGuard(c.reason);
        return {
          id: this.ticket(u, c.type, c.targetId || "", c.reason),
          message: "Request recorded for the outfynd team.",
        };
      }
      case "reviewTicket": {
        this.auth(u, ["admin", "support"]);
        const row = this.store.get<DataRow>(
          "SELECT * FROM tickets WHERE id=?",
          c.id,
        );
        if (!row) this.fail("Ticket not found", 404);
        const t = parse<SupportTicket>(row.data);
        this.store.run(
          "UPDATE tickets SET status=?,data=? WHERE id=?",
          c.status,
          json({
            ...t,
            status: c.status,
            reason: t.reason + "\nReview: " + c.reason,
          }),
          t.id,
        );
        if (t.type === "Report look" && t.targetId && c.status === "resolved")
          this.store.run(
            "UPDATE looks SET status='published' WHERE id=? AND status='review'",
            t.targetId,
          );
        if (t.type === "Report look" && t.targetId && c.status === "rejected")
          this.store.run(
            "UPDATE looks SET status='hidden' WHERE id=?",
            t.targetId,
          );
        if (
          t.type === "Listing review" &&
          t.targetId &&
          ["resolved", "rejected"].includes(c.status)
        ) {
          const p = this.product(t.targetId);
          const {
            variants: _variants,
            price: _price,
            floor: _floor,
            version: _version,
            ...details
          } = p;
          this.store.run(
            "UPDATE products SET data=? WHERE id=?",
            json({
              ...details,
              moderation: c.status === "resolved" ? "approved" : "hidden",
            }),
            p.id,
          );
          this.refreshEligibility();
        }
        if (
          t.type === "Request privacy review" &&
          t.targetId &&
          ["resolved", "rejected"].includes(c.status)
        ) {
          const r = this.request(t.targetId);
          if (r.expiresAt <= this.now())
            this.fail("The request expired before review.");
          this.store.run(
            "UPDATE requests SET status=? WHERE id=?",
            c.status === "resolved" ? "open" : "cancelled",
            r.id,
          );
          this.refreshEligibility();
          if (c.status === "resolved")
            for (const v of this.store.all<{ vendor_id: string }>(
              "SELECT vendor_id FROM request_vendors WHERE request_id=?",
              r.id,
            ))
              this.notice(
                this.vendor(v.vendor_id).ownerId,
                "A new private fit request",
                "Reviewed garment regions are available in your workspace.",
                "/workspace",
              );
        }
        if (
          t.type === "Offer evidence review" &&
          t.targetId &&
          ["resolved", "rejected"].includes(c.status)
        ) {
          const o = this.offer(t.targetId);
          this.store.run(
            "UPDATE offers SET status=? WHERE id=?",
            c.status === "resolved" ? "open" : "rejected",
            o.id,
          );
          if (c.status === "resolved")
            this.notice(
              this.request(o.requestId).buyerId!,
              "New reviewed private offer",
              "Product evidence passed human review. Compare the offer and exact variant.",
              "/requests",
            );
        }
        this.audit(
          u.id,
          "moderation." + c.status,
          t.targetId || t.id,
          c.reason,
        );
        return {};
      }
      case "policy": {
        this.auth(u, ["admin"]);
        if (c.creatorBps > c.commissionBps)
          this.fail("Creator share cannot exceed the platform commission.");
        const p = {
          ...this.policy(),
          version: this.id("policy"),
          commissionBps: c.commissionBps,
          creatorBps: c.creatorBps,
          payoutHours: c.payoutHours,
          returnHours: c.returnHours,
          automaticPayout: c.automaticPayout,
        };
        this.store.run(
          "UPDATE settings SET value=? WHERE key=?",
          json(p),
          "policy",
        );
        this.audit(u.id, "pricing.policy", p.version);
        return { message: "Versioned policy saved for future orders." };
      }
    }
  }
  requestMatches(request: FitRequest) {
    const matches = matchingAdapter.match(request, this.inventory());
    if (!request.aiAnalysisId) return matches;
    const row = this.store.get<{ result: string }>(
      "SELECT result FROM ai_analyses WHERE id=? AND owner_id=? AND status='completed'",
      request.aiAnalysisId,
      request.buyerId!,
    );
    if (!row) return matches;
    const result = parse<PersistedAIResult>(row.result);
    return request.regions.flatMap((region) => {
      const garment = result.garments.find(
        (garment) =>
          garment.id === region.id &&
          garment.category === region.category &&
          sameRegion(garment, region),
      );
      const rank = new Map(
        (garment ? result.visualRanks[garment.id] || [] : []).map(
          (candidate, index) => [candidate.productId, index],
        ),
      );
      return matchingAdapter
        .match({ ...request, regions: [region] }, this.inventory())
        .map((match) => ({
          ...match,
          regionId: region.id,
          ...(rank.has(match.productId) && match.label === "Similar"
            ? {
                reason:
                  "Local CLIP visual suggestion; your confirmed category, colour, size and stock requirements are satisfied. Product identity remains unverified.",
              }
            : {}),
        }))
        .sort(
          (a, b) =>
            (rank.get(a.productId) ?? 10000) - (rank.get(b.productId) ?? 10000),
        );
    });
  }
  ticket(u: User, type: string, targetId: string, reason: string) {
    const id = this.id("ticket");
    const t = {
      id,
      ownerId: u.id,
      type,
      targetId,
      status: "open",
      reason,
      createdAt: this.now(),
    };
    this.store.run(
      "INSERT INTO tickets VALUES(?,?,?,?)",
      id,
      u.id,
      "open",
      json(t),
    );
    return id;
  }
  refreshEligibility() {
    for (const row of this.store.all<{ id: string }>(
      "SELECT id FROM requests WHERE status='open'",
    )) {
      const r = this.request(row.id);
      for (const p of this.inventory())
        if (r.regions.some((region) => region.category === p.category))
          this.store.run(
            "INSERT OR IGNORE INTO request_vendors VALUES(?,?)",
            r.id,
            p.vendorId,
          );
      this.store.run(
        "INSERT INTO jobs VALUES(?,?,?,?,?)",
        this.id("job"),
        "match",
        this.now(),
        "queued",
        json({ id: r.id }),
      );
    }
  }
  private checkoutFingerprint(
    bag: BagItem[],
    country: string,
    city: string,
    mode: string,
    address?: DeliveryAddress,
  ) {
    return JSON.stringify({
      country,
      city: city.trim(),
      mode,
      ...(address ? { savedAddress: [address.id, address.version] } : {}),
      lines: bag
        .map((item) => [
          item.id,
          item.variantId,
          item.quantity,
          item.price,
          item.negotiatedPrice ?? null,
          item.version,
          item.product.price,
          item.product.version,
        ])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    });
  }
  createCheckoutQuote(
    actor: User | null,
    input: CheckoutQuoteInput,
    reference: ExchangeRate,
  ): CheckoutQuote {
    const user = this.auth(actor, ["buyer", "creator"]);
    const parsed = checkoutQuoteSchema.safeParse(input);
    if (!parsed.success) this.fail("Check the currency and delivery location.");
    const savedAddress = this.checkoutAddress(
      user,
      parsed.data.savedAddressId,
      parsed.data.addressVersion,
    );
    const destination = savedAddress
      ? {
          ...parsed.data,
          country: savedAddress.country,
          city: savedAddress.city,
        }
      : parsed.data;
    if (!this.demo)
      this.fail(
        "Native-currency reference quotes are available only in the demo.",
        409,
      );
    if (
      destination.currency !== accountingCurrency &&
      serviceReadiness().some(
        (service) => service.name === "payments" && service.available,
      )
    )
      this.fail(
        "The connected payment provider bills in the listing currency. Native-currency demo checkout requires external payments to be off.",
        409,
      );
    if (
      reference.base !== accountingCurrency ||
      reference.quote !== destination.currency ||
      !Number.isFinite(reference.rate) ||
      reference.rate <= 0 ||
      (destination.currency === accountingCurrency && reference.rate !== 1) ||
      !Number.isFinite(Date.parse(reference.date)) ||
      Date.now() - Date.parse(reference.date) > 7 * 86400000 ||
      Date.parse(reference.date) - Date.now() > 86400000
    )
      this.fail("A recent matching reference rate is required.", 409);
    return this.store.tx(() => {
      const bag = this.bag(user.id);
      if (!bag.length) this.fail("Your bag is empty.");
      if (
        bag.some(
          (item) => (item.product.country || "NG") !== destination.country,
        )
      )
        this.fail(
          "A cross-border delivery quote is required for these listings.",
          409,
        );
      for (const item of bag) {
        if (
          item.price !== item.product.price ||
          item.version !== item.product.version
        )
          this.fail(
            "Approve the updated prices in your bag before requesting a checkout total.",
            409,
          );
        if (this.vendor(item.product.vendorId).status !== "approved")
          this.fail("A seller in your bag is no longer available.", 409);
      }
      const sourceSubtotal = bag.reduce(
        (sum, item) =>
          sum + (item.negotiatedPrice ?? item.price) * item.quantity,
        0,
      );
      const sourceDelivery = deliveryQuote(
        bag.map((item) => item.product),
        destination.city,
        destination.deliveryMode,
      );
      const total = convertMinor(
        sourceSubtotal + sourceDelivery,
        accountingCurrency,
        destination.currency,
        reference.rate,
      );
      const subtotal = convertMinor(
        sourceSubtotal,
        accountingCurrency,
        destination.currency,
        reference.rate,
      );
      if (total < 1)
        this.fail(
          "This total is below the minimum billable amount in that currency. Choose another currency.",
          409,
        );
      const id = this.id("checkout-quote");
      const quote: CheckoutQuote = {
        ...destination,
        id,
        quoteId: id,
        mode: "demo-reference",
        subtotal,
        delivery: total - subtotal,
        total,
        sourceCurrency: accountingCurrency,
        sourceSubtotal,
        sourceDelivery,
        sourceTotal: sourceSubtotal + sourceDelivery,
        rate: reference.rate,
        rateDate: reference.date,
        quotedAt: this.now(),
        expiresAt: this.later(5 / 60),
      };
      this.store.run(
        "INSERT INTO checkout_quotes(id,owner_id,expires_at,fingerprint,data) VALUES(?,?,?,?,?)",
        id,
        user.id,
        quote.expiresAt,
        this.checkoutFingerprint(
          bag,
          destination.country,
          destination.city,
          destination.deliveryMode,
          savedAddress,
        ),
        json(quote),
      );
      return quote;
    });
  }
  checkout(
    u: User,
    c: Extract<Command, { action: "checkout" }>,
  ): CommandResult {
    this.auth(u, ["buyer", "creator"]);
    const existing = this.store.get<{ id: string }>(
      "SELECT id FROM orders WHERE buyer_id=? AND idempotency_key=?",
      u.id,
      c.key,
    );
    if (existing) return { id: existing.id };
    const savedAddress = this.checkoutAddress(
      u,
      c.savedAddressId,
      c.addressVersion,
    );
    if (savedAddress)
      c = {
        ...c,
        country: savedAddress.country,
        city: savedAddress.city,
        address: deliveryAddressText(savedAddress),
      };
    this.jobs();
    const bag = this.bag(u.id);
    if (!bag.length) this.fail("Your bag is empty.");
    const deliveryCountry = c.country || u.country || "NG";
    if (bag.some((b) => (b.product.country || "NG") !== deliveryCountry))
      this.fail(
        "A cross-border delivery quote is required for these listings. Choose sellers in the delivery country.",
        409,
      );
    const policy = this.policy();
    for (const b of bag) {
      if (this.vendor(b.product.vendorId).status !== "approved")
        this.fail(b.product.name + " is no longer available from this vendor.");
      if (b.version !== b.product.version || b.price !== b.product.price)
        this.fail(
          b.product.name +
            " has a new price. Approve the affected prices in your bag before checkout.",
          409,
        );
      if (
        b.quantity >
        b.product.variants.find((v) => v.id === b.variantId)!.stock -
          b.product.variants.find((v) => v.id === b.variantId)!.reserved
      )
        this.fail(
          b.product.name +
            " · " +
            b.size +
            " is no longer in stock. Remove it or select an alternative.",
          409,
        );
    }
    const subtotal = bag.reduce(
        (n, b) => n + (b.negotiatedPrice ?? b.price) * b.quantity,
        0,
      ),
      delivery = deliveryQuote(
        bag.map((b) => b.product),
        c.city,
        c.deliveryMode,
      ),
      id = this.id("order"),
      until = this.later(policy.reservationMinutes / 60);
    let billing: BillingSnapshot | undefined;
    const chargeCurrency = c.billingCurrency || accountingCurrency;
    if (chargeCurrency !== accountingCurrency || c.quoteId) {
      if (!c.quoteId || !c.billingCurrency)
        this.fail(
          "Request and review a checkout total in the selected currency first.",
          409,
        );
      if (
        chargeCurrency !== accountingCurrency &&
        serviceReadiness().some(
          (service) => service.name === "payments" && service.available,
        )
      )
        this.fail(
          "The connected payment provider does not support this checkout currency.",
          409,
        );
      const row = this.store.get<{
        owner_id: string;
        expires_at: string;
        fingerprint: string;
        data: string;
        order_id: string | null;
      }>(
        "SELECT * FROM checkout_quotes WHERE id=? AND owner_id=?",
        c.quoteId,
        u.id,
      );
      if (!row) this.fail("Checkout quote not found.", 404);
      if (row.order_id)
        this.fail(
          "This checkout quote has already been used. Request another total.",
          409,
        );
      if (row.expires_at <= this.now())
        this.fail("Your checkout quote expired. Request a new total.", 409);
      const quote = parse<CheckoutQuote>(row.data);
      if (
        quote.currency !== chargeCurrency ||
        quote.sourceCurrency !== accountingCurrency ||
        quote.sourceTotal !== subtotal + delivery ||
        row.fingerprint !==
          this.checkoutFingerprint(
            bag,
            deliveryCountry,
            c.city,
            c.deliveryMode,
            savedAddress,
          )
      )
        this.fail(
          "Your bag, currency or delivery changed. Request a new checkout total.",
          409,
        );
      billing = {
        currency: quote.currency,
        subtotal: quote.subtotal,
        delivery: quote.delivery,
        total: quote.total,
        sourceCurrency: quote.sourceCurrency,
        sourceTotal: quote.sourceTotal,
        rate: quote.rate,
        rateDate: quote.rateDate,
        quotedAt: quote.quotedAt,
        quoteId: quote.id,
        mode: "demo-reference",
      };
    }
    for (const vid of new Set(bag.map((b) => b.product.vendorId))) {
      const v = this.vendor(vid),
        caps = {
          New: [3, 10000000],
          Established: [15, 50000000],
          Trusted: [50, 200000000],
          Elite: [200, 1000000000],
        }[v.tier];
      const open = this.store.get<{ count: number; amount: number }>(
        "SELECT COUNT(DISTINCT order_id) count,COALESCE(SUM(amount),0) amount FROM order_lines WHERE vendor_id=? AND status NOT IN ('delivered','refunded','cancelled','expired')",
        vid,
      )!;
      const addition = bag
        .filter((b) => b.product.vendorId === vid)
        .reduce((n, b) => n + (b.negotiatedPrice ?? b.price) * b.quantity, 0);
      if (open.count >= caps[0] || open.amount + addition > caps[1])
        this.fail(
          v.name +
            " has reached its current fulfilment limit. Choose another vendor.",
          409,
        );
    }
    const order = {
      id,
      buyerId: u.id,
      status: "awaiting_payment",
      subtotal,
      delivery,
      total: subtotal + delivery,
      city: c.city,
      country: deliveryCountry,
      currency: "NGN",
      ...(billing ? { billing } : {}),
      address: c.address,
      deliveryMode: c.deliveryMode,
      createdAt: this.now(),
      reservationUntil: until,
      paymentId: "sim-" + id,
    };
    this.store.run(
      "INSERT INTO orders VALUES(?,?,?,?,?,?,?,?,?)",
      id,
      u.id,
      c.key,
      order.status,
      subtotal,
      delivery,
      order.total,
      until,
      json(order),
    );
    if (billing) {
      const used = this.store.run(
        "UPDATE checkout_quotes SET order_id=? WHERE id=? AND owner_id=? AND order_id IS NULL",
        id,
        billing.quoteId,
        u.id,
      );
      if (used.changes !== 1)
        this.fail("This checkout quote is no longer available.", 409);
    }
    for (const b of bag) {
      const p = b.product;
      const price = b.negotiatedPrice ?? b.price;
      let creatorId: string | undefined;
      if (b.lookId) {
        const look = this.look(b.lookId);
        const click = this.store.get<{ created_at: string }>(
          "SELECT created_at FROM social WHERE user_id=? AND kind='attribution' AND target_id=?",
          u.id,
          b.lookId,
        );
        if (
          click &&
          new Date(click.created_at).getTime() +
            policy.attributionDays * 86400000 >=
            new Date(this.now()).getTime() &&
          look.creatorId !== u.id
        )
          creatorId = look.creatorId;
      }
      const snapshot: Snapshot = {
        productId: p.id,
        variantId: b.variantId,
        name: p.name,
        size: b.size,
        colour: p.colour,
        chart: p.chart,
        vendorId: p.vendorId,
        vendorName: this.vendor(p.vendorId).name,
        image: p.image,
        price,
        version: p.version,
        quantity: b.quantity,
        creatorId,
        sourceLookId: creatorId ? b.lookId : undefined,
        pricingModel: p.pricingModel || "commission",
        vendorNet: p.vendorNet,
        rewardBps: policy.creatorBps,
        commissionBps: policy.commissionBps,
        policyVersion: policy.version,
        payoutHours: policy.payoutHours,
        returnHours: policy.returnHours,
      };
      const shares = allocation(
        price * b.quantity,
        !!creatorId,
        p.pricingModel || "commission",
        p.vendorNet === undefined ? undefined : p.vendorNet * b.quantity,
        policy.commissionBps,
        policy.creatorBps,
      );
      const lineId = this.id("line");
      const line: OrderLine = {
        id: lineId,
        orderId: id,
        vendorId: p.vendorId,
        snapshot,
        status: "reserved",
        amount: price * b.quantity,
        reward: shares.creator,
        vendorPayable: shares.vendor,
        platform: shares.platform,
      };
      this.store.run(
        "INSERT INTO order_lines VALUES(?,?,?,?,?,?,?,?,?,?)",
        lineId,
        id,
        p.vendorId,
        b.variantId,
        b.quantity,
        line.amount,
        "reserved",
        null,
        null,
        json(line),
      );
      const changed = this.store.run(
        "UPDATE variants SET reserved=reserved+? WHERE id=? AND stock-reserved>=?",
        b.quantity,
        b.variantId,
        b.quantity,
      );
      if (changed.changes !== 1) this.fail(p.name + " just sold out.", 409);
      this.store.run(
        "INSERT INTO reservations VALUES(?,?,?,?,?)",
        lineId,
        b.variantId,
        b.quantity,
        until,
        "held",
      );
    }
    this.audit(
      u.id,
      "checkout.reserved",
      id,
      "Immutable variant and pricing snapshots; " + policy.version,
    );
    return { id };
  }
  confirmProviderPayout(payoutId: string, operationId: string) {
    const operation = this.store.get<{ owner_id: string; status: string }>(
      "SELECT owner_id,status FROM service_operations WHERE id=? AND kind='payout' AND subject_id=? AND environment='test'",
      operationId,
      payoutId,
    );
    if (
      !operation ||
      !["pending", "review", "running"].includes(operation.status)
    )
      this.fail(
        "No matching provider transfer is awaiting reconciliation.",
        409,
      );
    return this.command(
      this.user(operation.owner_id),
      { action: "payout", id: payoutId, decision: "confirm" },
      operationId,
    );
  }
  payment(
    u: User,
    c: Extract<Command, { action: "payment" }>,
    provider?: { operationId: string },
  ): CommandResult {
    const o = this.order(c.orderId);
    if (o.buyerId !== u.id) this.fail("Order not found", 404);
    const external = this.store.get<{
      id: string;
      environment: string;
      payment_provider: string;
    }>(
      "SELECT id,environment,payment_provider FROM service_operations WHERE kind='payment' AND subject_id=?",
      o.id,
    );
    let providerPaymentsAvailable = false;
    try {
      providerPaymentsAvailable = !!serviceReadiness().find(
        (service) => service.name === "payments",
      )?.available;
    } catch {}
    if (
      (external && external.id !== provider?.operationId) ||
      (!provider && providerPaymentsAvailable)
    )
      this.fail(
        "This order uses hosted checkout. Check the provider payment instead of using the simulator.",
        409,
      );
    if (provider && (!external || external.environment !== "test"))
      this.fail("No matching provider test payment is available.", 409);
    const seen = this.store.get<{ order_id: string }>(
      "SELECT order_id FROM payment_events WHERE id=?",
      c.eventId,
    );
    if (seen) {
      if (seen.order_id !== o.id)
        this.fail("Payment event belongs to another order.", 409);
      return { id: o.id, message: "Duplicate event ignored." };
    }
    if (["paid", "delivered", "partially_refunded"].includes(o.status))
      return { id: o.id, message: "Payment already confirmed." };
    if (
      !["awaiting_payment", "payment_failed", "payment_pending"].includes(
        o.status,
      ) ||
      o.reservationUntil <= this.now()
    )
      this.fail(
        "This reservation expired or was cancelled. Review your bag and check out again.",
      );
    const result = provider
      ? { confirmed: true }
      : paymentAdapter.confirm(o.id, c.result);
    this.store.run(
      "INSERT INTO payment_events VALUES(?,?,?,?)",
      c.eventId,
      o.id,
      c.result,
      this.now(),
    );
    if (!result.confirmed) {
      this.store.run(
        "UPDATE orders SET status=? WHERE id=?",
        c.result === "failure" ? "payment_failed" : "payment_pending",
        o.id,
      );
      return {
        id: o.id,
        message:
          c.result === "failure"
            ? "Simulated payment failed. You can retry before the reservation expires."
            : "Awaiting simulated server confirmation. No fulfilment released.",
      };
    }
    for (const l of o.lines) {
      this.store.run(
        "UPDATE variants SET stock=stock-?,reserved=reserved-?,sold=sold+? WHERE id=?",
        l.snapshot.quantity,
        l.snapshot.quantity,
        l.snapshot.quantity,
        l.snapshot.variantId,
      );
      this.store.run(
        "UPDATE reservations SET status='consumed' WHERE line_id=?",
        l.id,
      );
      this.store.run("UPDATE order_lines SET status='paid' WHERE id=?", l.id);
      const vendorOwner = this.vendor(l.vendorId).ownerId;
      this.ledger("sale-" + l.id, l.id, {
        payment: l.amount,
        ["vendor:" + vendorOwner]: -l.vendorPayable,
        ...(l.snapshot.creatorId
          ? { ["creator:" + l.snapshot.creatorId]: -l.reward }
          : {}),
        platform: -l.platform,
      });
      if (l.snapshot.creatorId)
        this.store.run(
          "INSERT OR IGNORE INTO rewards VALUES(?,?,?,?,?)",
          this.id("reward"),
          l.snapshot.creatorId,
          l.id,
          l.reward,
          "pending",
        );
    }
    this.ledger("delivery-" + o.id, o.id, {
      payment: o.delivery,
      delivery: -o.delivery,
    });
    for (const vendorId of new Set(o.lines.map((l) => l.vendorId))) {
      const id = this.id("parcel");
      const p: Parcel = {
        id,
        orderId: o.id,
        vendorId,
        status: "awaiting_vendor",
        code: randomBytes(3).toString("hex").toUpperCase(),
        lines: o.lines.filter((l) => l.vendorId === vendorId).map((l) => l.id),
        scans: [],
        assignedRiderId: "rider",
        assignedHubId: "hub",
      };
      this.store.run(
        "INSERT INTO packages VALUES(?,?,?,?,?)",
        id,
        o.id,
        vendorId,
        p.status,
        json(p),
      );
      this.notice(
        this.vendor(vendorId).ownerId,
        "New paid fulfilment task",
        "Confirm the exact variants and capture evidence before dispatch.",
        "/workspace",
      );
    }
    this.store.run("UPDATE orders SET status='paid' WHERE id=?", o.id);
    for (const l of o.lines)
      this.store.run(
        "DELETE FROM bag WHERE user_id=? AND variant_id=?",
        u.id,
        l.snapshot.variantId,
      );
    this.audit(
      u.id,
      "payment.confirmed",
      o.id,
      provider
        ? `${external?.payment_provider === "opay" ? "OPay" : "Paystack"} test transaction verified on the server; no real money charged`
        : "Local server simulator; no money charged",
    );
    this.notice(
      u.id,
      provider
        ? "Your provider test payment is confirmed"
        : "Your demo order is confirmed",
      "One order, " +
        new Set(o.lines.map((l) => l.vendorId)).size +
        " vendor tasks.",
      "/orders/" + o.id,
    );
    return {
      id: o.id,
      message: provider
        ? `${external?.payment_provider === "opay" ? "OPay" : "Paystack"} test payment verified. No real money was charged.`
        : "Demo payment confirmed. No real money was charged.",
    };
  }
  makeOffer(u: User, c: Extract<Command, { action: "offer" }>): CommandResult {
    const v = this.ownVendor(u),
      r = this.request(c.requestId),
      p = this.product(c.productId);
    if (p.moderation && p.moderation !== "approved")
      this.fail("Product evidence needs moderation before quoting.");
    if (
      p.vendorId !== v.id ||
      !this.store.get(
        "SELECT 1 FROM request_vendors WHERE request_id=? AND vendor_id=?",
        r.id,
        v.id,
      )
    )
      this.fail("Request not available to this vendor.", 403);
    if (r.status !== "open" || r.expiresAt <= this.now())
      this.fail("This request has closed.");
    const variant = p.variants.find((a) => a.id === c.variantId);
    if (!variant) this.fail("Confirm an actual size variant.");
    if (c.price < p.floor!)
      this.fail("The offer is below your authorised minimum.");
    if (
      !r.regions.some(
        (region) =>
          region.category === p.category &&
          region.size === variant.size &&
          region.quantity === c.quantity,
      )
    )
      this.fail(
        "The offer must match the requested category, size and quantity.",
      );
    if (
      ["Exact", "Similar"].includes(c.kind) &&
      variant.stock - variant.reserved < c.quantity
    )
      this.fail("In-stock offers require available units.");
    if (this.later(c.leadHours) > r.deadline)
      this.fail("The lead time misses the buyer’s deadline.");
    this.ownMedia(u, c.evidence, true);
    if (
      c.kind === "Exact" &&
      (!c.identity ||
        c.identity !== p.identity ||
        !r.fixture ||
        !p.id.startsWith(r.fixture.replace("look", "piece") + "-"))
    )
      this.fail(
        "Exact needs corroborated catalogue identity. Use Similar for unverified visual matches.",
      );
    const id = this.id("offer");
    const o: Offer = {
      id,
      requestId: r.id,
      vendorId: v.id,
      productId: p.id,
      variantId: variant.id,
      kind: c.kind,
      price: c.price,
      quantity: c.quantity,
      leadHours: c.leadHours,
      expiresAt: this.later(c.expiresHours),
      evidence: c.evidence,
      status: c.evidence.startsWith("demo:") ? "open" : "review",
      rounds: 0,
      identity: c.identity,
    };
    this.store.run(
      "INSERT INTO offers VALUES(?,?,?,?,?,?,?)",
      id,
      r.id,
      v.id,
      p.id,
      o.status,
      o.expiresAt,
      json(o),
    );
    if (o.status === "review")
      this.ticket(
        u,
        "Offer evidence review",
        o.id,
        "Review actual product evidence for contact details, QR codes, item identity and size-label accuracy.",
      );
    if (o.status === "open")
      this.notice(
        r.buyerId!,
        "A new " + c.kind.toLowerCase() + " offer",
        p.name + " · " + variant.size,
        "/requests",
      );
    this.audit(u.id, "offer.created", id, c.kind);
    return { id, message: "Private structured offer submitted." };
  }
  scan(u: User, c: Extract<Command, { action: "scan" }>): CommandResult {
    const row = this.store.get<DataRow>(
      "SELECT * FROM packages WHERE id=?",
      c.packageId,
    );
    if (!row) this.fail("Package not found", 404);
    const p = { ...parse<Parcel>(row.data), status: String(row.status) };
    if (p.code !== c.code) this.fail("Package handover code does not match.");
    const role =
      c.kind === "hub_received" || c.kind === "consolidated" ? "hub" : "rider";
    this.auth(u, [role]);
    if ((role === "rider" ? p.assignedRiderId : p.assignedHubId) !== u.id)
      this.fail("Package not found", 404);
    if (
      this.store.get(
        "SELECT id FROM scans WHERE package_id=? AND kind=?",
        p.id,
        c.kind,
      )
    )
      return { message: "Scan already recorded." };
    const expected: Record<string, string[]> = {
      collected: ["ready"],
      hub_received: ["collected"],
      consolidated: ["hub_received"],
      dispatched: ["consolidated"],
      failed_pickup: ["ready"],
      damaged: ["collected", "hub_received", "consolidated", "dispatched"],
      missing: ["collected", "hub_received", "consolidated", "dispatched"],
    };
    if (!expected[c.kind].includes(p.status))
      this.fail(
        "This handover is out of sequence. Current status: " + p.status,
      );
    this.store.run(
      "INSERT INTO scans VALUES(?,?,?,?,?)",
      this.id("scan"),
      p.id,
      c.kind,
      u.id,
      this.now(),
    );
    if (["failed_pickup", "damaged", "missing"].includes(c.kind)) {
      this.store.run(
        "UPDATE packages SET data=? WHERE id=?",
        json({ ...p, exception: c.kind }),
        p.id,
      );
      this.notice(
        this.order(p.orderId).buyerId,
        "Delivery needs attention",
        c.kind.replaceAll("_", " ") + " · outfynd is reviewing this package.",
        "/orders/" + p.orderId,
      );
    } else
      this.store.run("UPDATE packages SET status=? WHERE id=?", c.kind, p.id);
    this.audit(u.id, "package." + c.kind, p.id);
    return { message: "Handover scan saved." };
  }
  resolveDispute(
    u: User,
    c: Extract<Command, { action: "resolveDispute" }>,
  ): CommandResult {
    const row = this.store.get<DataRow>(
      "SELECT * FROM disputes WHERE id=?",
      c.id,
    );
    if (!row) this.fail("Case not found", 404);
    const d = { ...parse<Dispute>(row.data), status: String(row.status) },
      l = this.line(d.lineId);
    if (c.outcome === "Appeal") {
      if (d.buyerId !== u.id && u.role !== "admin")
        this.fail("Case not found", 404);
      if (d.status === "open" || d.status === "appeal")
        this.fail("The case is already under review.");
      this.store.run(
        "UPDATE disputes SET status='appeal',data=? WHERE id=?",
        json({
          ...d,
          status: "appeal",
          history: [
            ...d.history,
            { action: "Appeal · " + c.reason, at: this.now(), actorId: u.id },
          ],
        }),
        d.id,
      );
      return {};
    }
    this.auth(u, ["admin", "support"]);
    if (!["open", "appeal", "exchange", "replacement"].includes(d.status))
      this.fail("This case was already resolved.");
    if (c.outcome === "Refund") {
      if (l.status === "refunded") this.fail("This item was already refunded.");
      const vendorOwner = this.vendor(l.vendorId).ownerId;
      this.ledger("refund-" + l.id, l.id, {
        payment: -l.amount,
        ["vendor:" + vendorOwner]: l.vendorPayable,
        ...(l.snapshot.creatorId
          ? { ["creator:" + l.snapshot.creatorId]: l.reward }
          : {}),
        platform: l.platform,
      });
      this.store.run(
        "UPDATE order_lines SET status='refunded' WHERE id=?",
        l.id,
      );
      this.store.run(
        "UPDATE rewards SET status='reversed' WHERE line_id=?",
        l.id,
      );
      this.store.run(
        "UPDATE payouts SET status='cancelled' WHERE id IN (SELECT payout_id FROM payout_lines WHERE line_id=?) AND status!='bank_confirmed'",
        l.id,
      );
      this.store.run(
        "UPDATE orders SET status='partially_refunded' WHERE id=?",
        l.orderId,
      );
    }
    const status =
      c.outcome === "Fit exchange"
        ? "exchange"
        : c.outcome === "Replacement"
          ? "replacement"
          : "resolved";
    const next = {
      ...d,
      status,
      outcome: c.outcome,
      history: [
        ...d.history,
        { action: c.outcome + " · " + c.reason, at: this.now(), actorId: u.id },
      ],
    };
    this.store.run(
      "UPDATE disputes SET status=?,data=? WHERE id=?",
      status,
      json(next),
      d.id,
    );
    this.audit(u.id, "dispute." + c.outcome, d.id, c.reason);
    this.notice(
      d.buyerId,
      "Item case updated",
      c.outcome + " · " + c.reason,
      "/orders/" + d.orderId,
    );
    return { message: "Resolution saved with an audit history." };
  }
}
