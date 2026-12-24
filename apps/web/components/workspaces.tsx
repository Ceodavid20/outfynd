"use client";
import { MoneyInput, LocationFields } from "./regional-inputs";
import { useMarket } from "./market-context";
import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Package,
  Plus,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Search,
} from "lucide-react";
import {
  type Product,
  type Vendor,
  type FitRequest,
  type OrderLine,
} from "@outfynd/domain";
import { useApp } from "./context";
import {
  Header,
  Primary,
  Empty,
  Modal,
  DemoNotice,
  Field,
  Status,
  IconButton,
} from "./ui";
export default function Workspaces() {
  const { data, go } = useApp();
  const role = data.user?.role;
  if (!role || !["vendor", "admin", "support", "rider", "hub"].includes(role))
    return (
      <>
        <Header title="Workspace" bag={false} />
        <Empty
          title="A workspace for every role"
          detail="Sign in with your business account to continue."
          action="Sign in"
          path="/login"
        />
      </>
    );
  return (
    <>
      <Header
        title={
          role === "vendor"
            ? "Seller studio"
            : role === "admin"
              ? "Operations"
              : role === "support"
                ? "Platform support"
                : role === "rider"
                  ? "Rider tasks"
                  : "Hub workspace"
        }
        bag={false}
      >
        <IconButton label="Business account" onClick={() => go("/account")}>
          <RefreshCw size={20} />
        </IconButton>
      </Header>
      <div className="page-scroll workspace-scroll">
        <DemoNotice />
        {role === "vendor" ? (
          <VendorWorkspace />
        ) : role === "admin" || role === "support" ? (
          <Operations support={role === "support"} />
        ) : (
          <Logistics hub={role === "hub"} />
        )}
      </div>
    </>
  );
}
export function VendorWorkspace({
  activeTab,
  onTabChange,
  showTabs = true,
}: {
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  showTabs?: boolean;
} = {}) {
  const { money, localDate } = useMarket();
  const { data, send } = useApp();
  const vendor = data.vendors.find((v) => v.ownerId === data.user?.id);
  const [localTab, setLocalTab] = useState("Overview"),
    [newProduct, setNewProduct] = useState(false),
    [offer, setOffer] = useState<FitRequest | null>(null);
  const tab = activeTab ?? localTab,
    setTab = onTabChange ?? setLocalTab;
  if (!vendor)
    return (
      <p className="padded">No vendor application is linked to this account.</p>
    );
  const products = data.products.filter((p) => p.vendorId === vendor.id),
    lines = data.orders
      .flatMap((o) => o.lines)
      .filter((l) => l.vendorId === vendor.id);
  const tabs = [
    "Overview",
    "Inventory",
    "Requests",
    "Offers",
    "Fulfilment",
    "Returns",
    "Payouts",
    "Application",
  ];
  return (
    <>
      <div className="workspace-title">
        <span className="eyebrow">YOUR INDEPENDENT STOREFRONT</span>
        <h2>{vendor.name}</h2>
        <div className="workspace-meta">
          <Status>{vendor.status}</Status>
          <span>
            {vendor.city} · {vendor.kind} · {vendor.tier}
          </span>
        </div>
      </div>
      {showTabs && (
        <div className="workspace-tabs">
          {tabs.map((t) => (
            <button
              className="chip"
              key={t}
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <div className="workspace-body">
        {vendor.status !== "approved" && (
          <div className="change-alert">
            <b>
              {vendor.status === "pending"
                ? "Your application is under review."
                : "Your storefront needs review."}
            </b>
            <p>
              {vendor.reason ||
                "Unapproved sellers cannot publish inventory, quote or receive automatic matches."}
            </p>
            <button
              className="text-button"
              onClick={() => setTab("Application")}
            >
              Open application tracker
            </button>
          </div>
        )}
        {tab === "Overview" && (
          <>
            <div className="metric-grid">
              <Metric
                label="Available variants"
                value={String(
                  products.reduce(
                    (n, p) =>
                      n + p.variants.filter((v) => v.stock > v.reserved).length,
                    0,
                  ),
                )}
              />
              <Metric
                label="Open item tasks"
                value={String(
                  lines.filter((l) => ["paid", "ready"].includes(l.status))
                    .length,
                )}
              />
              <Metric
                label="Pending vendor earnings"
                value={money(
                  lines
                    .filter((l) => !l.settledAt && l.status !== "refunded")
                    .reduce((n, l) => n + l.vendorPayable, 0),
                )}
              />
              <Metric
                label="Eligible for payout"
                value={money(
                  data.payouts
                    .filter((p) => p.status === "eligible")
                    .reduce((n, p) => n + p.amount, 0),
                )}
              />
            </div>
            <section className="surface">
              <h3>Your trust level: {vendor.tier}</h3>
              <p>
                {vendor.completed} synthetic successful deliveries in the seed
                profile. Trust progression requires delivery, reliability and
                dispute review. A paid plan cannot buy a badge.
              </p>
              <p className="small-note">
                New: 3 open orders / {money(10000000)} · Established: 15 / {money(50000000)} ·
                Trusted: 50 / {money(200000000)} · Elite: individual review. Caps are
                enforced atomically at checkout.
              </p>
            </section>
            <section className="surface">
              <h3>Today’s next steps</h3>
              <div className="task-shortcuts">
                <button onClick={() => setTab("Fulfilment")}>
                  <Package />
                  Prepare paid pieces
                  <ChevronRight size={17} />
                </button>
                <button onClick={() => setTab("Requests")}>
                  <Search />
                  Review relevant fit requests
                  <ChevronRight size={17} />
                </button>
                <button onClick={() => setNewProduct(true)}>
                  <Plus />
                  List a size variant
                  <ChevronRight size={17} />
                </button>
              </div>
            </section>
          </>
        )}
        {tab === "Inventory" && (
          <>
            <div className="between">
              <h3>{products.length} listings</h3>
              <button
                className="secondary"
                disabled={vendor.status !== "approved"}
                onClick={() => setNewProduct(true)}
              >
                <Plus size={17} />
                List product
              </button>
            </div>
            {products.map((p) => (
              <InventoryProduct key={p.id} product={p} />
            ))}
          </>
        )}
        {tab === "Requests" && (
          <>
            {data.requests.length ? (
              data.requests.map((r) => (
                <section className="surface vendor-request" key={r.id}>
                  <div className="between">
                    <h3>Private fit request</h3>
                    <Status>{r.status}</Status>
                  </div>
                  <p>
                    {r.city} ·{" "}
                    {r.preference === "exact"
                      ? "Exact identity requested"
                      : "Similar options welcome"}{" "}
                    · {r.intent}
                  </p>
                  <p>Deadline {localDate(r.deadline)}</p>
                  <div className="vendor-regions">
                    {r.regions.map((region) => (
                      <div key={region.id}>
                        {region.mediaId ? (
                          <img
                            src={"/api/media/" + region.mediaId}
                            alt={"Only the " + region.category + " region"}
                          />
                        ) : (
                          <span className="fixture-label">
                            Known garment fixture
                          </span>
                        )}
                        <b>{region.category}</b>
                        <p>
                          {region.colour || "Any colour"} · {region.size} ×{" "}
                          {region.quantity}
                        </p>
                      </div>
                    ))}
                  </div>
                  <p className="small-note">
                    Buyer identity, maximum spend, full private photo and other
                    sellers’ offers are hidden.
                  </p>
                  <button
                    className="secondary"
                    disabled={r.status !== "open"}
                    onClick={() => setOffer(r)}
                  >
                    Submit structured offer
                    <ArrowUpRight size={17} />
                  </button>
                </section>
              ))
            ) : (
              <p className="muted">
                No eligible requests yet. Only relevant approved sellers are
                notified.
              </p>
            )}
          </>
        )}
        {tab === "Offers" &&
          data.offers.map((o) => (
            <section className="surface" key={o.id}>
              <div className="between">
                <h3>{products.find((p) => p.id === o.productId)?.name}</h3>
                <Status>{o.status}</Status>
              </div>
              <p>
                {o.kind} · {money(o.price)} · {o.leadHours}h lead time
              </p>
              <p>
                Expires {localDate(o.expiresAt)} · round {o.rounds}/3
              </p>
              {o.counterPrice && (
                <>
                  <p>Buyer’s structured counter: {money(o.counterPrice)}</p>
                  <button
                    className="secondary"
                    onClick={() =>
                      void send({
                        action: "offerDecision",
                        id: o.id,
                        decision: "accept-counter",
                      })
                    }
                  >
                    Accept authorised counter
                  </button>
                </>
              )}
            </section>
          ))}
        {tab === "Fulfilment" && (
          <>
            {lines.length ? (
              lines.map((l) => <VendorLine key={l.id} line={l} />)
            ) : (
              <p className="muted">
                Paid pieces appear here after server-confirmed payment.
              </p>
            )}
          </>
        )}
        {tab === "Returns" && (
          <>
            {data.disputes.length ? (
              data.disputes.map((d) => (
                <section className="surface" key={d.id}>
                  <h3>{d.kind}</h3>
                  <Status>{d.status}</Status>
                  <p>{d.evidence}</p>
                  <p className="small-note">
                    {d.kind === "Fit exchange"
                      ? "Fit-exchange review; not classified as vendor fraud."
                      : "Only the affected item is held. Review the saved variant and measurement chart."}
                  </p>
                  <button
                    className="text-button"
                    onClick={() =>
                      void send({
                        action: "ticket",
                        type: "Support",
                        targetId: d.id,
                        reason:
                          "Please review the product and size evidence for this return.",
                      })
                    }
                  >
                    Request platform review
                  </button>
                </section>
              ))
            ) : (
              <p className="muted">No item return cases.</p>
            )}
          </>
        )}
        {tab === "Payouts" && (
          <>
            <section className="surface">
              <h3>Protected payout timing</h3>
              <p>
                Vendor earnings begin pending. Eligibility starts after the
                later of the configured return and settlement windows, currently{" "}
                {Math.max(data.policy.payoutHours, data.policy.returnHours)}{" "}
                hours after receipt. Disputes hold the affected line.
              </p>
              <p className="small-note">
                Submitted is distinct from bank-confirmed. All transfers here
                are simulated.
              </p>
            </section>
            {data.payouts.map((p) => (
              <section className="surface" key={p.id}>
                <div className="between">
                  <b>{money(p.amount)}</b>
                  <Status>{p.status}</Status>
                </div>
                <p>
                  {p.id} · {localDate(p.createdAt)}
                </p>
              </section>
            ))}
            {!data.payouts.length && (
              <p className="muted">No eligible payout records yet.</p>
            )}
          </>
        )}
        {tab === "Application" && <VendorApplication vendor={vendor} />}
      </div>
      {newProduct && (
        <Modal
          title="List a real size variant"
          onClose={() => setNewProduct(false)}
        >
          <NewProduct done={() => setNewProduct(false)} />
        </Modal>
      )}
      {offer && (
        <Modal title="Submit a private offer" onClose={() => setOffer(null)}>
          <OfferForm
            request={offer}
            products={products}
            done={() => setOffer(null)}
          />
        </Modal>
      )}
    </>
  );
}
function ReviewEvidence({ targetId }: { targetId?: string }) {
  const { data } = useApp();
  if (!targetId) return null;
  const post = data.reviewItems.find((i) => i.id === targetId),
    p = data.products.find((p) => p.id === targetId),
    r = data.requests.find((r) => r.id === targetId),
    o = data.offers.find((o) => o.id === targetId);
  const photos = post
    ? [post.image]
    : p
      ? [p.image]
      : r
        ? [
            ...(r.mediaId ? ["/api/media/" + r.mediaId] : []),
            ...r.regions
              .filter((i) => i.mediaId)
              .map((i) => "/api/media/" + i.mediaId),
          ]
        : o && !o.evidence.startsWith("demo:")
          ? ["/api/media/" + o.evidence]
          : [];
  return (
    <div className="review-evidence">
      {photos.map((src, i) => (
        <a href={src} key={src} target="_blank" rel="noreferrer">
          <img src={src} alt={"Private moderation evidence " + (i + 1)} />
        </a>
      ))}
      {post && <p>{post.caption}</p>}
      <p className="small-note">
        Review contact details, QR codes, payment solicitations and the actual
        garment / size evidence before approving.
      </p>
    </div>
  );
}
function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}
function InventoryProduct({ product: p }: { product: Product }) {
  const { money, currency } = useMarket();
  const { send } = useApp();
  const [editing, setEditing] = useState(false);
  return (
    <section className="inventory-product">
      <div className="inventory-product-head">
        <img src={p.image} alt={p.name} />
        <div>
          <h3>{p.name}</h3>
          <p>
            {p.colour} · {p.sizeSystem} · {p.city}
          </p>
          <b>{money(p.price)}</b>
          <p className="small-note">
            Private authorised minimum: {money(p.floor || p.price)}
          </p>
        </div>
        <button className="text-button" onClick={() => setEditing(!editing)}>
          {editing ? "Done" : "Edit stock"}
        </button>
      </div>
      <div className="variant-table">
        <div className="variant-table-row heading">
          <span>Size</span>
          <span>Available</span>
          <span>Reserved</span>
          <span>Sold</span>
        </div>
        {p.variants.map((v) => (
          <div className="variant-table-row" key={v.id}>
            <b>{v.size}</b>
            <span>{v.stock - v.reserved}</span>
            <span>{v.reserved}</span>
            <span>{v.sold}</span>
            {editing && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void send({
                    action: "stock",
                    variantId: v.id,
                    stock: Number(f.get("stock")),
                    price: Number(f.get("price")),
                  });
                }}
              >
                <input
                  aria-label={"Total stock " + v.size}
                  name="stock"
                  type="number"
                  min={v.reserved}
                  defaultValue={v.stock}
                />
                <MoneyInput
                  aria-label={"Price " + v.size + " (" + currency + ")"}
                  name="price"
                  defaultMinor={p.price}
                />
                <button className="chip" type="submit">
                  Save
                </button>
              </form>
            )}
          </div>
        ))}
      </div>
      <details>
        <summary>Measurements & evidence</summary>
        <p>{p.chart}</p>
        <p className="small-note">
          {p.imageKind} · {p.condition} · product identity{" "}
          {p.identity || "Not corroborated"}
        </p>
      </details>
    </section>
  );
}
function NewProduct({ done }: { done: () => void }) {
 const { currency } = useMarket();
  const { send, upload } = useApp();
  const [media, setMedia] = useState("demo:piece-1-3");
  const [pricingModel, setPricingModel] = useState<"commission" | "fixed">(
    "commission",
  );
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const result = await send({
          action: "listProduct",
          name: String(f.get("name")),
          category: f.get("category") as "Jeans",
          colour: String(f.get("colour")),
          price: Number(f.get("price")),
          floor: Number(f.get("floor")),
          pricingModel,
          vendorNet:
            pricingModel === "fixed" ? Number(f.get("net")) : undefined,
          negotiationEnabled: f.get("negotiation") === "on",
          chart: String(f.get("chart")),
          sizeSystem: String(f.get("system")),
          prepHours: Number(f.get("lead")),
          mediaId: media,
          identity: String(f.get("identity")),
          variants: String(f.get("variants"))
            .split("\n")
            .filter(Boolean)
            .map((row) => {
              const [size, stock] = row.split("|");
              return { size: size.trim(), stock: Number(stock) };
            }),
        });
        if (result) done();
      }}
    >
      <Field label="Garment name">
        <input name="name" required placeholder="Wide-leg dark jeans" />
      </Field>
      <Field label="Pricing agreement">
        <select
          value={pricingModel}
          onChange={(e) =>
            setPricingModel(e.target.value as "commission" | "fixed")
          }
        >
          <option value="commission">
            Ordinary sale · 10% commission once
          </option>
          <option value="fixed">
            Authorised fixed retail · agreed supplier net
          </option>
        </select>
      </Field>
      {pricingModel === "fixed" && (
        <Field label={`Agreed private supplier net per piece (${currency})`}>
          <MoneyInput
            name="net"
            required
            defaultMinor={2400000}
          />
        </Field>
      )}
      <label className="native-check">
        <input name="negotiation" type="checkbox" />
        Opt in to bounded negotiation above my authorised floor
      </label>
      <div className="form-grid">
        <Field label="Category">
          <select name="category">
            {[
              "Jeans",
              "Jackets",
              "Tops",
              "Trousers",
              "Skirts",
              "Shoes",
              "Bags",
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Colour">
          <input name="colour" required defaultValue="Dark denim" />
        </Field>
        <Field label={`Retail price (${currency})`}>
          <MoneyInput
            name="price"
            required
            defaultMinor={3000000}
          />
        </Field>
        <Field label={`Private authorised floor (${currency})`}>
          <MoneyInput
            name="floor"
            required
            defaultMinor={2700000}
          />
        </Field>
        <Field label="Size system">
          <input
            name="system"
            required
            defaultValue="Waist / inseam in inches"
          />
        </Field>
        <Field label="Preparation time (hours)">
          <input name="lead" type="number" required min={0} defaultValue={24} />
        </Field>
      </div>
      <Field label="Vendor measurements and size chart">
        <textarea
          name="chart"
          required
          defaultValue="Waist 34 inches. Inseam 32 inches. Hip 44 inches. Garment laid flat and measured."
        />
      </Field>
      <Field label="Size variants: one size | total stock per line">
        <textarea
          name="variants"
          required
          defaultValue={"W34 / L32 | 2\nW36 / L34 | 3"}
        />
      </Field>
      <Field label="Corroborated product identity (optional)">
        <input
          name="identity"
          placeholder="Supplier product / model reference"
        />
      </Field>
      <Field label="Actual garment and size-label photograph">
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) {
              const result = await upload(file);
              if (result) setMedia(result.id);
            }
          }}
        />
      </Field>
      <p className="small-note">
        {media.startsWith("demo:")
          ? "Supplied reference fixture selected for local testing. This is not live vendor evidence."
          : "Your private upload is selected as product evidence."}
      </p>
      <Primary type="submit">Publish variant inventory</Primary>
    </form>
  );
}
function OfferForm({
  request,
  products,
  done,
}: {
  request: FitRequest;
  products: Product[];
  done: () => void;
}) {
 const { currency } = useMarket();
  const { send, upload } = useApp();
  const [pid, setPid] = useState(
      products.find((p) =>
        request.regions.some((r) => r.category === p.category),
      )?.id ||
        products[0]?.id ||
        "",
    ),
    [evidence, setEvidence] = useState("demo:inventory-capture");
  const p = products.find((p) => p.id === pid);
  if (!p)
    return <p>Create a listing with an actual size variant before quoting.</p>;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (
          await send({
            action: "offer",
            requestId: request.id,
            productId: pid,
            variantId: String(f.get("variant")),
            kind: f.get("kind") as "Similar",
            price: Number(f.get("price")),
            quantity: Number(f.get("quantity")),
            leadHours: Number(f.get("lead")),
            expiresHours: Number(f.get("expiry")),
            evidence,
            identity: String(f.get("identity")),
          })
        )
          done();
      }}
    >
      <Field label="Your actual product">
        <select value={pid} onChange={(e) => setPid(e.target.value)}>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Offer type">
        <select name="kind">
          <option>Similar</option>
          <option>Exact</option>
          <option>Can source</option>
          <option>Can recreate</option>
        </select>
      </Field>
      <p className="small-note">
        Exact requires corroborated identity. In-stock and future sourcing
        offers stay distinct.
      </p>
      <div className="form-grid">
        <Field label="Exact size">
          <select name="variant" key={pid}>
            {p.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.size} · {v.stock - v.reserved} available
              </option>
            ))}
          </select>
        </Field>
        <Field label="Quantity">
          <input name="quantity" type="number" min={1} defaultValue={1} />
        </Field>
        <Field label={`Total retail price per piece (${currency})`}>
          <MoneyInput
            key={"price" + pid}
            name="price"
            defaultMinor={p.price}
          />
        </Field>
        <Field label="Lead time (hours)">
          <input name="lead" type="number" min={0} defaultValue={24} />
        </Field>
        <Field label="Offer expires in (hours)">
          <input
            name="expiry"
            type="number"
            min={1}
            max={168}
            defaultValue={24}
          />
        </Field>
        <Field label="Product identity">
          <input
            key={"identity" + pid}
            name="identity"
            defaultValue={p.identity || ""}
          />
        </Field>
      </div>
      <Field label="Fresh product / size evidence">
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) {
              const result = await upload(f);
              if (result) setEvidence(result.id);
            }
          }}
        />
      </Field>
      <DemoNotice>
        {evidence.startsWith("demo:")
          ? "Synthetic evidence fixture is selected. No live verified exact claim."
          : "Your uploaded product evidence will be available only to this buyer and authorised review staff."}
      </DemoNotice>
      <p>
        Vendor receives 90% in the demo commission model. Creator rewards, if
        eligible, come from the platform share.
      </p>
      <Primary type="submit">Submit private offer</Primary>
    </form>
  );
}
function VendorLine({ line: l }: { line: OrderLine }) {
  const { money } = useMarket();
  const { send, upload } = useApp();
  const [confirmed, setConfirmed] = useState(false),
    [evidence, setEvidence] = useState("demo:ordered-variant-capture");
  return (
    <section className="surface vendor-line">
      <div className="inventory-product-head">
        <img src={l.snapshot.image} alt={l.snapshot.name} />
        <div>
          <h3>{l.snapshot.name}</h3>
          <p>
            <b>{l.snapshot.size}</b> · {l.snapshot.colour} ×{" "}
            {l.snapshot.quantity}
          </p>
          <Status>{l.status}</Status>
        </div>
      </div>
      <p>
        Retail {money(l.amount)} · Vendor net {money(l.vendorPayable)} · one
        commission charge
      </p>
      <details>
        <summary>Immutable order measurements</summary>
        <p>{l.snapshot.chart}</p>
        <p>
          Version {l.snapshot.version} · any change requires explicit buyer
          approval.
        </p>
      </details>
      {["paid", "ready"].includes(l.status) && (
        <>
          <label className="native-check">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            I have confirmed the exact product, colour and ordered size label.
          </label>
          <Field label="Capture garment and size-label evidence">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  const result = await upload(f);
                  if (result) setEvidence(result.id);
                }
              }}
            />
          </Field>
          <p className="small-note">
            {evidence.startsWith("demo:")
              ? "Synthetic evidence capture for this local order."
              : "Private order evidence selected."}
          </p>
          <button
            className="secondary"
            onClick={() =>
              void send({
                action: "fulfil",
                lineId: l.id,
                variantConfirmed: confirmed,
                evidence,
              })
            }
          >
            Confirm exact variant & mark ready
            <Check size={17} />
          </button>
          <button
            className="text-button danger-link"
            onClick={() =>
              void send({ action: "unavailableLine", lineId: l.id })
            }
          >
            Report unavailable · request buyer decision
          </button>
        </>
      )}
    </section>
  );
}
function VendorApplication({ vendor: v }: { vendor: Vendor }) {
  const { localDate } = useMarket();
  const { send, upload } = useApp();
  const [evidence, setEvidence] = useState("demo:guided-inventory-capture");
  return (
    <section className="surface application-tracker">
      <h3>Application & trust review</h3>
      <Status>{v.status}</Status>
      <ol className="timeline">
        <li className="complete">
          <span />
          Email and phone · synthetic provider
        </li>
        <li className={v.verification.includes("passed") ? "complete" : ""}>
          <span />
          Consent, identity and liveness · synthetic result
        </li>
        <li className={v.evidence ? "complete" : ""}>
          <span />
          Guided stock / workshop evidence
        </li>
        <li className={v.status === "approved" ? "complete" : ""}>
          <span />
          Human operations approval
        </li>
      </ol>
      <p>{v.verification}</p>
      <p className="small-note">
        Only provider references and outcomes are retained in this demo. No NIN,
        bank account or raw biometric is requested.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void send({
            action: "onboardVendor",
            name: String(f.get("name")),
            city: String(f.get("city")),
              country: String(f.get("country")),
            kind: f.get("kind") as "Tailor",
            challenge: String(f.get("challenge")),
            evidence,
            consent: f.get("consent") === "on",
          });
        }}
      >
        <Field label="Storefront name">
          <input name="name" defaultValue={v.name} required />
        </Field>
        <div className="form-grid">
          <LocationFields country={v.country} city={v.city} cityLabel="Pickup city" />
          <Field label="Seller type">
            <select name="kind" defaultValue={v.kind}>
              {["Stockist", "Home seller", "Sourcing agent", "Tailor"].map(
                (k) => (
                  <option key={k}>{k}</option>
                ),
              )}
            </select>
          </Field>
        </div>
        <button
          className="secondary"
          type="button"
          onClick={() => void send({ action: "vendorChallenge" })}
        >
          Generate fresh capture code
          <RefreshCw size={16} />
        </button>
        {v.challengeExpiresAt && (
          <p className="small-note">
            Code expires {localDate(v.challengeExpiresAt)}. Include it in the
            guided capture.
          </p>
        )}
        <Field label={"In-app capture code: " + v.challenge}>
          <input
            name="challenge"
            required
            placeholder="Enter the code shown above"
          />
        </Field>
        <Field label="Inventory / workshop evidence">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                const result = await upload(f);
                if (result) setEvidence(result.id);
              }
            }}
          />
        </Field>
        <p className="small-note">
          {evidence.startsWith("demo:")
            ? "Synthetic guided-capture evidence selected for local testing."
            : "Private verification evidence selected."}
        </p>
        <label className="native-check">
          <input name="consent" type="checkbox" required />I consent to the
          synthetic identity, liveness and payout-name checks.
        </label>
        <Primary type="submit">Submit application for review</Primary>
      </form>
      <button
        className="text-button"
        onClick={() =>
          void send({
            action: "ticket",
            type: "Appeal vendor decision",
            targetId: v.id,
            reason: "Please review my vendor application decision.",
          })
        }
      >
        Appeal a decision
      </button>
    </section>
  );
}
function Logistics({ hub }: { hub: boolean }) {
  const { localDate } = useMarket();
  const { data, send } = useApp();
  const parcels = data.orders.flatMap((o) =>
    o.packages.map((p) => ({ ...p, order: o })),
  );
  return (
    <div className="workspace-body">
      <div className="workspace-title">
        <span className="eyebrow">
          {hub
            ? "CHECK. CONSOLIDATE. HAND OVER."
            : "ONE STOP CLOSER TO A GREAT FIT."}
        </span>
        <h2>{hub ? "Your hub queue" : "Assigned pickup & delivery tasks"}</h2>
        <p className="muted">
          Manual code entry is enabled for the local demo. Every scan is
          recorded once.
        </p>
      </div>
      {!parcels.length && (
        <p className="surface">No paid fulfilment tasks yet.</p>
      )}
      {parcels.map((p) => (
        <section className="surface logistics-task" key={p.id}>
          <div className="between">
            <h3>{data.vendors.find((v) => v.id === p.vendorId)?.name}</h3>
            <Status>{p.status.replaceAll("_", " ")}</Status>
          </div>
          <p>
            {p.id} · order {p.orderId}
          </p>
          <p>
            {data.vendors.find((v) => v.id === p.vendorId)?.city} →{" "}
            {p.order.city}
            {p.order.address ? " · " + p.order.address : ""}
          </p>
          <div className="package-checklist">
            {p.order.lines
              .filter((l) => p.lines.includes(l.id))
              .map((l) => (
                <p key={l.id}>
                  <Package size={16} />
                  {l.snapshot.name} · {l.snapshot.size} · {l.snapshot.colour}
                </p>
              ))}
          </div>
          <p className="small-note">
            Check the garment, exact size label, seal and condition before each
            handover.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void send({
                action: "scan",
                packageId: p.id,
                code: String(f.get("code")),
                kind: f.get("kind") as "collected",
              });
            }}
          >
            <div className="form-grid">
              <Field label={"Demo package code: " + p.code}>
                <input name="code" required placeholder="Scan or type code" />
              </Field>
              <Field label="Handover event">
                <select name="kind">
                  {(hub
                    ? ["hub_received", "consolidated"]
                    : [
                        "collected",
                        "dispatched",
                        "failed_pickup",
                        "damaged",
                        "missing",
                      ]
                  ).map((k) => (
                    <option value={k} key={k}>
                      {k.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <button className="secondary" type="submit">
              <ScanLine size={18} />
              Record handover
            </button>
          </form>
          {p.exception && (
            <p className="form-error">
              Exception: {p.exception.replaceAll("_", " ")}
            </p>
          )}
          <div className="scan-history">
            {p.scans.map((s) => (
              <p key={s.id}>
                <Check size={14} />
                {s.kind.replaceAll("_", " ")} · {localDate(s.at)}
              </p>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
function Operations({ support }: { support: boolean }) {
  const { money, localDate } = useMarket();
  const { data, send } = useApp();
  const [tab, setTab] = useState(support ? "Cases" : "Overview"),
    [review, setReview] = useState<Vendor | null>(null),
    [caseId, setCaseId] = useState<string | null>(null);
  const tabs = support
    ? ["Cases", "Moderation", "Support"]
    : [
        "Overview",
        "Vendors",
        "Orders",
        "Cases",
        "Moderation",
        "Payouts",
        "Pricing",
        "Audit",
      ];
  return (
    <>
      <div className="workspace-title">
        <span className="eyebrow">PERSISTED OPERATIONS · LOCAL DEMO</span>
        <h2>
          {support
            ? "Help that stays on-platform."
            : "Every piece accounted for."}
        </h2>
        <p className="muted">
          Review real records from this local database. No live verification,
          transfers or dispatches.
        </p>
      </div>
      <div className="workspace-tabs">
        {tabs.map((t) => (
          <button
            className="chip"
            key={t}
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="workspace-body">
        {tab === "Overview" && (
          <>
            <div className="metric-grid">
              {data.metrics &&
                [
                  {
                    label: "Order merchandise value",
                    value: money(data.metrics.merchandise),
                  },
                  {
                    label: "Gross platform share",
                    value: money(data.metrics.grossPlatform),
                  },
                  {
                    label: "Delivery funds",
                    value: money(data.metrics.delivery),
                  },
                  {
                    label: "Refunded merchandise",
                    value: money(data.metrics.refunds),
                  },
                  {
                    label: "Provider costs (simulator)",
                    value: money(data.metrics.providerCosts),
                  },
                  {
                    label: "Net contribution before other costs",
                    value: money(data.metrics.netContribution),
                  },
                  {
                    label: "Paid orders",
                    value: String(data.metrics.paidOrders),
                  },
                  {
                    label: "Stock gaps",
                    value: String(data.metrics.stockGaps),
                  },
                ].map((m) => <Metric key={m.label} {...m} />)}
            </div>
            <section className="surface">
              <h3>Controllable demo clock</h3>
              <p>
                Now {localDate(data.now)}. Advancing runs reservation expiry,
                request matching, offer expiry and eligible settlements.
              </p>
              <div className="inline-actions">
                {[1, 24, 49, 168].map((hours) => (
                  <button
                    className="chip"
                    key={hours}
                    onClick={() => void send({ action: "advanceClock", hours })}
                  >
                    +{hours} hours
                  </button>
                ))}
              </div>
            </section>
            <section className="surface">
              <h3>Balanced append-only ledger</h3>
              <p>
                {data.ledger.length} entries · trial balance{" "}
                <b>{money(data.ledger.reduce((n, l) => n + l.amount, 0))}</b>
              </p>
              <details>
                <summary>Inspect journal entries</summary>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Transaction</th>
                        <th>Account</th>
                        <th>Kobo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.ledger.map((l) => (
                        <tr key={l.id}>
                          <td>{l.transactionId}</td>
                          <td>{l.account}</td>
                          <td>{l.amount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </section>
          </>
        )}
        {tab === "Vendors" &&
          data.vendors.map((v) => (
            <section className="surface" key={v.id}>
              <div className="between">
                <h3>{v.name}</h3>
                <Status>{v.status}</Status>
              </div>
              <p>
                {v.city} · {v.kind} · {v.tier} · {v.completed} synthetic
                deliveries
              </p>
              <p>{v.verification}</p>
              <p className="small-note">
                {v.evidence || "No inventory / workshop evidence yet."}
              </p>
              <button className="secondary" onClick={() => setReview(v)}>
                Review application
                <ShieldCheck size={16} />
              </button>
            </section>
          ))}
        {tab === "Orders" &&
          data.orders.map((o) => (
            <section className="surface" key={o.id}>
              <div className="between">
                <b>{o.id}</b>
                <Status>{o.status}</Status>
              </div>
              <p>
                {o.lines.length} pieces · {o.packages.length} vendor packages ·{" "}
                {money(o.total)}
              </p>
              {o.lines.map((l) => (
                <p key={l.id}>
                  {l.snapshot.name} · {l.snapshot.size} · {l.status} · vendor
                  net {money(l.vendorPayable)}
                </p>
              ))}
            </section>
          ))}
        {tab === "Cases" && (
          <>
            {data.disputes.length ? (
              data.disputes.map((d) => {
                const line = data.orders
                  .flatMap((o) => o.lines)
                  .find((l) => l.id === d.lineId);
                return (
                  <section className="surface" key={d.id}>
                    <div className="between">
                      <h3>{d.kind}</h3>
                      <Status>{d.status}</Status>
                    </div>
                    <p>
                      {line?.snapshot.name} · ordered {line?.snapshot.size} ·{" "}
                      {line?.snapshot.colour}
                    </p>
                    <p>{d.evidence}</p>
                    <p className="small-note">
                      Saved measurement chart: {line?.snapshot.chart}
                    </p>
                    <p>
                      {d.kind === "Fit exchange"
                        ? "Correct supplied size; fit-exchange route. Do not mark vendor fraud automatically."
                        : "Compare exact ordered variant against actual label and product evidence. Only this line is held."}
                    </p>
                    <button
                      className="secondary"
                      onClick={() => setCaseId(d.id)}
                    >
                      Review resolution
                    </button>
                  </section>
                );
              })
            ) : (
              <p className="muted">No dispute cases.</p>
            )}
          </>
        )}
        {(tab === "Moderation" || tab === "Support") && (
          <>
            {data.tickets.length ? (
              data.tickets.map((t) => (
                <section className="surface" key={t.id}>
                  <div className="between">
                    <h3>{t.type}</h3>
                    <Status>{t.status}</Status>
                  </div>
                  <p>{t.targetId}</p>
                  <p>{t.reason}</p>
                  <ReviewEvidence targetId={t.targetId} />
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      void send({
                        action: "reviewTicket",
                        id: t.id,
                        status: f.get("status") as "resolved",
                        reason: String(f.get("reason")),
                      });
                    }}
                  >
                    <Field label="Human review reason">
                      <textarea
                        name="reason"
                        required
                        placeholder="Record what was checked and the reason for the decision."
                      />
                    </Field>
                    <div className="form-grid">
                      <Field label="Decision">
                        <select name="status">
                          <option value="reviewing">
                            Request more information / review
                          </option>
                          <option value="resolved">
                            Resolve / approve reviewed content
                          </option>
                          <option value="rejected">
                            Reject / hide reported content
                          </option>
                        </select>
                      </Field>
                      <button className="secondary" type="submit">
                        Save review
                      </button>
                    </div>
                  </form>
                </section>
              ))
            ) : (
              <p className="muted">
                The moderation and support queues are clear.
              </p>
            )}
          </>
        )}
        {tab === "Payouts" && (
          <>
            {data.payouts.length ? (
              data.payouts.map((p) => (
                <section className="surface" key={p.id}>
                  <div className="between">
                    <h3>{money(p.amount)}</h3>
                    <Status>{p.status}</Status>
                  </div>
                  <p>
                    {p.userId} · {p.lineIds.join(", ")}
                  </p>
                  <div className="inline-actions">
                    {p.status === "eligible" && (
                      <button
                        className="secondary"
                        onClick={() =>
                          void send({
                            action: "payout",
                            id: p.id,
                            decision: "submit",
                          })
                        }
                      >
                        Submit demo payout
                      </button>
                    )}
                    {p.status === "submitted" && (
                      <button
                        className="secondary"
                        onClick={() =>
                          void send({
                            action: "payout",
                            id: p.id,
                            decision: "confirm",
                          })
                        }
                      >
                        Simulate bank confirmation
                      </button>
                    )}
                    {!["bank_confirmed", "cancelled"].includes(p.status) && (
                      <button
                        className="text-button"
                        onClick={() =>
                          void send({
                            action: "payout",
                            id: p.id,
                            decision: "cancel",
                          })
                        }
                      >
                        Cancel payout
                      </button>
                    )}
                  </div>
                </section>
              ))
            ) : (
              <p className="muted">
                No eligible payout records. Deliver an order and advance the
                test clock beyond its return window.
              </p>
            )}
          </>
        )}
        {tab === "Pricing" && (
          <section className="surface">
            <h3>Versioned demo commercial policy</h3>
            <p>
              Current version: {data.policy.version}. Existing order-line
              percentages stay in their immutable snapshots.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void send({
                  action: "policy",
                  commissionBps: Number(f.get("commission")),
                  creatorBps: Number(f.get("creator")),
                  payoutHours: Number(f.get("payout")),
                  returnHours: Number(f.get("returns")),
                  automaticPayout: f.get("auto") === "on",
                });
              }}
            >
              <div className="form-grid">
                <Field label="Commission (basis points)">
                  <input
                    name="commission"
                    type="number"
                    min={0}
                    max={2500}
                    defaultValue={data.policy.commissionBps}
                  />
                </Field>
                <Field label="Creator share from platform (basis points)">
                  <input
                    name="creator"
                    type="number"
                    min={0}
                    max={1000}
                    defaultValue={data.policy.creatorBps}
                  />
                </Field>
                <Field label="Payout delay after receipt (hours)">
                  <input
                    name="payout"
                    type="number"
                    min={0}
                    defaultValue={data.policy.payoutHours}
                  />
                </Field>
                <Field label="Return window (hours)">
                  <input
                    name="returns"
                    type="number"
                    min={1}
                    defaultValue={data.policy.returnHours}
                  />
                </Field>
              </div>
              <label className="native-check">
                <input
                  name="auto"
                  type="checkbox"
                  defaultChecked={data.policy.automaticPayout}
                />
                Automatically submit eligible simulated payouts
              </label>
              <Primary type="submit">Save a new policy version</Primary>
            </form>
          </section>
        )}
        {tab === "Audit" && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Record / detail</th>
                </tr>
              </thead>
              <tbody>
                {data.audit.map((a) => (
                  <tr key={a.id}>
                    <td>{localDate(a.at)}</td>
                    <td>{a.actorId}</td>
                    <td>{a.action}</td>
                    <td>
                      {a.targetId}
                      <small>{a.detail}</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {review && (
        <Modal title={"Review " + review.name} onClose={() => setReview(null)}>
          <p>{review.verification}</p>
          <p>{review.evidence || "No evidence submitted."}</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await send({
                  action: "reviewVendor",
                  id: review.id,
                  decision: f.get("decision") as "approved",
                  reason: String(f.get("reason")),
                })
              )
                setReview(null);
            }}
          >
            <Field label="Decision">
              <select name="decision">
                <option value="pending">
                  Request information / inspection
                </option>
                <option value="approved">Approve</option>
                <option value="suspended">Suspend</option>
                <option value="rejected">Reject</option>
              </select>
            </Field>
            <Field label="Reason and review record">
              <textarea
                name="reason"
                required
                placeholder="Record verification, evidence and authority checks."
              />
            </Field>
            <Primary type="submit">Save vendor decision</Primary>
          </form>
        </Modal>
      )}
      {caseId && (
        <Modal
          title="Resolve the affected item"
          onClose={() => setCaseId(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await send({
                  action: "resolveDispute",
                  id: caseId,
                  outcome: f.get("outcome") as "Refund",
                  reason: String(f.get("reason")),
                })
              )
                setCaseId(null);
            }}
          >
            <Field label="Resolution">
              <select name="outcome">
                <option>Refund</option>
                <option>Replacement</option>
                <option>Fit exchange</option>
                <option>Reject</option>
              </select>
            </Field>
            <Field label="Evidence assessment, return logistics and reason">
              <textarea name="reason" required />
            </Field>
            <p className="small-note">
              Refunds reverse only this line’s vendor payable, platform share
              and creator reward. Original ledger entries remain intact.
            </p>
            <Primary type="submit">Record resolution</Primary>
          </form>
        </Modal>
      )}
    </>
  );
}
