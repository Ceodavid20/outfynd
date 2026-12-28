"use client";
import { LocationFields } from "./regional-inputs";
import { CountryButton, PriceNote } from "./market-provider";
import { useMarket } from "./market-context";
import { useState } from "react";
import HostedPayment from "./hosted-payment";
import {
  Bookmark,
  Camera,
  Package,
  Bell,
  ArrowUpRight,
  ChevronRight,
  Settings,
  RefreshCw,
  Check,
  LogOut,
  Plus,
  MapPin,
} from "lucide-react";
import { orderBilling, type OrderLine } from "@outfynd/domain";
import {
  formatMoney,
  countryName,
} from "../../../packages/domain/src/international";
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
export function Profile() {
  const { money } = useMarket();
  const { data, send, go, signIn } = useApp();
  const [edit, setEdit] = useState(false),
    [switcher, setSwitcher] = useState(false),
    [blockedOpen, setBlockedOpen] = useState(false),
    [library, setLibrary] = useState<"liked" | "following" | null>(null);
  const u = data.user;
  return (
    <>
      <Header title="Profile" />
      <div className="page-scroll profile-scroll">
        <section className="profile-region">
          <div>
            <h2>Your country & currency</h2>
            <p>Local prices, dates and preferences.</p>
          </div>
          <CountryButton />
        </section>
        <PriceNote />
        {u ? (
          <>
            <div className="profile-card">
              <span className="profile-avatar">
                {u.name
                  .split(" ")
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join("")}
              </span>
              <div>
                <span className="eyebrow">YOUR CORNER OF OUTFYND</span>
                <h2>{u.name}</h2>
                <p>
                  <span>{u.city}</span> · {u.role}
                </p>
              </div>
              <IconButton label="Edit profile" onClick={() => setEdit(true)}>
                <Settings size={21} />
              </IconButton>
            </div>
            <div className="profile-counts">
              <button onClick={() => go("/saved")}>
                <b>{data.saved.length}</b>
                <span>Saved looks</span>
              </button>
              <button onClick={() => setLibrary("liked")}>
                <b>{data.liked.length}</b>
                <span>Private likes</span>
              </button>
              <button onClick={() => setLibrary("following")}>
                <b>{data.following.length}</b>
                <span>Following</span>
              </button>
            </div>
          </>
        ) : (
          <div className="profile-welcome">
            <h2>Your style, all together.</h2>
            <p>
              Keep your favourite looks, track your pieces and make something
              your own.
            </p>
            <Primary onClick={signIn}>Sign in / Create account</Primary>
          </div>
        )}
        <div className="profile-menu">
          {[
            {
              icon: MapPin,
              label: "Delivery addresses",
              href: "/addresses",
              detail: "Your saved places, ready for checkout",
            },
            {
              icon: Package,
              label: "My orders",
              href: "/orders",
              detail: "Every piece, one place",
            },
            {
              icon: Camera,
              label: "Find my fit",
              href: "/find",
              detail: "Private photo requests",
            },
            {
              icon: Bell,
              label: "Activity & notifications",
              href: "/activity",
              detail: data.notices.filter((n) => !n.read).length + " unread",
            },
            {
              icon: Bookmark,
              label: "My fit requests",
              href: "/requests",
              detail: "Matches, offers and expiries",
            },
          ].map((item) => (
            <button key={item.href} onClick={() => go(item.href)}>
              <item.icon />
              <span>
                <b>{item.label}</b>
                <small>{item.detail}</small>
              </span>
              <ChevronRight size={18} />
            </button>
          ))}
          {u?.role === "buyer" && (
            <button
              onClick={async () => {
                if (await send({ action: "becomeCreator" })) go("/post");
              }}
            >
              <Plus />
              <span>
                <b>Become a creator</b>
                <small>Share original looks. Earn from eligible sales.</small>
              </span>
              <ArrowUpRight size={18} />
            </button>
          )}
          {u?.role === "creator" && (
            <button onClick={() => go("/post")}>
              <Plus />
              <span>
                <b>Post an original look</b>
                <small>Tag the pieces that make it yours</small>
              </span>
              <ArrowUpRight size={18} />
            </button>
          )}
        </div>
        {u?.role === "creator" && (
          <div className="earnings-card">
            <span className="eyebrow">CREATOR EARNINGS · DEMO</span>
            <div className="earnings-grid">
              {["pending", "available", "paid", "reversed"].map((status) => (
                <div key={status}>
                  <span>{status}</span>
                  <b>
                    {money(
                      data.rewards
                        .filter((r) => r.status === status)
                        .reduce((n, r) => n + r.amount, 0),
                    )}
                  </b>
                </div>
              ))}
            </div>
            <p>
              Original source posts earn 2% in the demo policy. Last eligible
              item selection within 7 days wins; reposts retain the original
              creator. Self-referrals and private uploads earn no reward.
            </p>
            <button
              className="secondary"
              onClick={() => void send({ action: "withdrawReward" })}
            >
              Withdraw available demo rewards
              <ArrowUpRight size={16} />
            </button>
            <div className="reward-history">
              {data.rewards.map((r) => (
                <p key={r.id}>
                  <span>
                    {r.lineId} · {r.status}
                  </span>
                  <b>{money(r.amount)}</b>
                </p>
              ))}
            </div>
          </div>
        )}
        {data.savedSearches.length > 0 && (
          <section className="surface">
            <h3>Saved searches & restock alerts</h3>
            {data.savedSearches.map((q) => (
              <div className="between" key={q}>
                <button
                  className="text-button"
                  onClick={() => go("/explore?q=" + encodeURIComponent(q))}
                >
                  {q}
                  <ArrowUpRight size={15} />
                </button>
                <button
                  className="text-button"
                  onClick={() =>
                    void send({ action: "social", kind: "search", targetId: q })
                  }
                >
                  Remove alert
                </button>
              </div>
            ))}
          </section>
        )}
        {data.demo && (
          <div className="demo-panel">
            <span className="eyebrow">EXPLORE THE LOCAL DEMO</span>
            <p>
              Try the shopping and creator journeys with another demo account.
            </p>
            <button className="secondary" onClick={() => setSwitcher(true)}>
              Switch demo account
              <RefreshCw size={17} />
            </button>
          </div>
        )}
        {u && (
          <div className="account-actions">
            {u.role === "creator" && (
              <button onClick={() => go("/creators/" + u.id)}>
                View public creator profile
                <ArrowUpRight size={15} />
              </button>
            )}
            <button
              onClick={() =>
                void send({
                  action: "ticket",
                  type: "Support",
                  reason: "I would like help from the outfynd support team.",
                })
              }
            >
              Get platform support
            </button>
            <button onClick={() => setEdit(true)}>
              Preferences & measurements
            </button>
            <button onClick={() => setBlockedOpen(true)}>
              Blocked profiles · {data.blocked.length}
            </button>
            <button onClick={() => void send({ action: "logout" })}>
              <LogOut size={15} />
              Sign out
            </button>
          </div>
        )}
        <p className="profile-brandline">See it. Fynd it. Wear it.</p>
      </div>
      {edit && u && (
        <Modal title="Your profile" onClose={() => setEdit(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await send({
                  action: "profile",
                  name: String(f.get("name")),
                  city: String(f.get("city")),
                  country: String(f.get("country")),
                  preferences: String(f.get("preferences")),
                  measurements: String(f.get("measurements")),
                  ...(u.role === "creator"
                    ? { bio: String(f.get("bio") || "") }
                    : {}),
                })
              )
                setEdit(false);
            }}
          >
            <Field label="Name">
              <input name="name" defaultValue={u.name} required />
            </Field>
            <LocationFields country={u.country} city={u.city} />
            <Field label="Style preferences (optional)">
              <input
                name="preferences"
                defaultValue={u.preferences}
                placeholder="Relaxed fits, earthy colours"
              />
            </Field>
            {u.role === "creator" && (
              <Field label="Public creator bio (optional)">
                <textarea
                  name="bio"
                  maxLength={160}
                  defaultValue={u.bio}
                  placeholder="Tell people about your style. Keep contact details off your public profile."
                />
              </Field>
            )}
            <Field label="Measurements (optional, private)">
              <textarea
                name="measurements"
                defaultValue={u.measurements}
                placeholder="Chest 102 cm, waist 34 in, inseam 32 in, foot 26.5 cm"
              />
            </Field>
            <p className="small-note">
              Use saved measurements to compare size charts. You still confirm
              each size yourself.
            </p>
            <Primary type="submit">Save profile</Primary>
          </form>
          <button
            className="danger-link"
            onClick={() => void send({ action: "deleteAccount" })}
          >
            Request account data deletion
          </button>
        </Modal>
      )}
      {blockedOpen && (
        <Modal title="Blocked profiles" onClose={() => setBlockedOpen(false)}>
          {data.blockedProfiles.length ? (
            data.blockedProfiles.map((profile) => (
              <div className="following-row" key={profile.id}>
                <b>{profile.name}</b>
                <button
                  className="chip"
                  onClick={() =>
                    void send({
                      action: "social",
                      kind: "blocked",
                      targetId: profile.id,
                    })
                  }
                >
                  Unblock {profile.name}
                </button>
              </div>
            ))
          ) : (
            <p className="muted">You haven’t blocked any profiles.</p>
          )}
        </Modal>
      )}
      {switcher && (
        <Modal title="Choose a demo account" onClose={() => setSwitcher(false)}>
          <p className="small-note">
            Synthetic accounts. Each role has its own server permissions.
          </p>
          <div className="account-switcher">
            {data.accounts.map((a) => (
              <button
                key={a.id}
                onClick={async () => {
                  if (await send({ action: "demoLogin", userId: a.id })) {
                    setSwitcher(false);
                  }
                }}
              >
                <span className="account-initial">{a.name[0]}</span>
                <span>
                  <b>{a.name}</b>
                  <small>
                    {a.role} · {a.city}
                  </small>
                </span>
                {a.id === u?.id ? (
                  <Check size={18} />
                ) : (
                  <ChevronRight size={18} />
                )}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {library && (
        <Modal
          title={library === "liked" ? "Your private likes" : "Following"}
          onClose={() => setLibrary(null)}
        >
          {library === "liked"
            ? data.looks
                .filter((l) => data.liked.includes(l.id))
                .map((l) => (
                  <button
                    className="library-row"
                    key={l.id}
                    onClick={() => {
                      setLibrary(null);
                      go("/look/" + l.id);
                    }}
                  >
                    <img src={l.image} alt="" />
                    <span>
                      {l.creator}
                      <b>{l.title}</b>
                    </span>
                    <ArrowUpRight size={18} />
                  </button>
                ))
            : data.looks
                .filter((l) => data.following.includes(l.creatorId))
                .filter(
                  (l, i, a) =>
                    a.findIndex((x) => x.creatorId === l.creatorId) === i,
                )
                .map((l) => (
                  <div className="following-row" key={l.creatorId}>
                    <b>{l.creator}</b>
                    <button
                      className="chip"
                      onClick={() =>
                        void send({
                          action: "social",
                          kind: "following",
                          targetId: l.creatorId,
                        })
                      }
                    >
                      Unfollow
                    </button>
                    <button
                      className="text-button"
                      onClick={() =>
                        void send({
                          action: "social",
                          kind: "blocked",
                          targetId: l.creatorId,
                        })
                      }
                    >
                      Block
                    </button>
                  </div>
                ))}
          {((library === "liked" && !data.liked.length) ||
            (library === "following" && !data.following.length)) && (
            <p className="muted">Nothing here yet. Discover a look you love.</p>
          )}
        </Modal>
      )}
    </>
  );
}
export function Orders() {
  const { locale, localDate } = useMarket();
  const { data, go } = useApp();
  return (
    <>
      <Header title="My orders" back />
      <div className="page-scroll padded">
        {data.orders.length ? (
          data.orders.map((order) => (
            <button
              className="order-card"
              key={order.id}
              onClick={() => go("/orders/" + order.id)}
            >
              <div className="order-card-images">
                {order.lines.slice(0, 4).map((l) => (
                  <img
                    key={l.id}
                    src={l.snapshot.image}
                    alt={l.snapshot.name}
                  />
                ))}
              </div>
              <div>
                <Status>{order.status.replaceAll("_", " ")}</Status>
                <h2>
                  {order.lines.length} pieces ·{" "}
                  {formatMoney(
                    orderBilling(order).total,
                    orderBilling(order).currency,
                    locale,
                  )}
                </h2>
                <p>{localDate(order.createdAt)}</p>
                <span>
                  {order.id}
                  <ChevronRight size={17} />
                </span>
              </div>
            </button>
          ))
        ) : (
          <Empty
            title="Your next look is waiting"
            detail="When you place a demo order, every piece and delivery update appears here."
          />
        )}
      </div>
    </>
  );
}
export function OrderDetail({ id }: { id: string }) {
  const { localDate, money: displayMoney, locale } = useMarket();
  const { data, send, go } = useApp();
  const o = data.orders.find((o) => o.id === id);
  const [claim, setClaim] = useState<OrderLine | null>(null),
    [receipt, setReceipt] = useState(false);
  if (!o)
    return (
      <>
        <Header title="Order" back />
        <Empty
          title="Order unavailable"
          detail="This order may belong to another account."
          action="My orders"
          path="/orders"
        />
      </>
    );
  const unpaid = [
    "awaiting_payment",
    "payment_failed",
    "payment_pending",
  ].includes(o.status);
  const successEvent = "success-" + o.id;
  const code = o.id.slice(-6).toUpperCase();
  const billing = orderBilling(o);
  const invoiceMoney = (amount: number) =>
    formatMoney(amount, billing.currency, locale);
  const money = (amount: number) =>
    o.billing
      ? `${o.currency} ${formatMoney(amount, o.currency, locale)}`
      : displayMoney(amount);
  return (
    <>
      <Header title="Your order" back />
      <div className="page-scroll padded order-detail">
        <div className="order-summary">
          <span className="eyebrow">ONE ORDER. EVERY PIECE.</span>
          <h2>
            {unpaid
              ? "One last step to your fit."
              : o.status === "delivered"
                ? "Your fit has arrived."
                : "Your look is coming together."}
          </h2>
          <Status>{o.status.replaceAll("_", " ")}</Status>
          <p className="small-note">
            {o.id} · {localDate(o.createdAt)}
          </p>
        </div>
        <DemoNotice />
        <section
          className="order-destination"
          aria-label="Delivery destination"
        >
          <h3>Deliver to</h3>
          <p>{o.address}</p>
          <p>
            {o.city} · {countryName(o.country || "NG")}
          </p>
        </section>
        {o.billing && (
          <p className="region-price-note" role="note">
            Confirmed demo billing: {billing.currency}{" "}
            {invoiceMoney(billing.total)}. This total stays fixed when your
            currency preferences change. Reference rate dated{" "}
            {o.billing.rateDate}. Item agreements and simulated adjustments use
            the original {o.currency} amounts; no real funds move.
          </p>
        )}
        {unpaid && (data.serviceFlags?.payments || o.paymentProvider) ? (
          o.billing && o.billing.currency !== "NGN" ? (
            <p className="change-alert" role="status">
              Connected checkout does not support this demo order’s{" "}
              {billing.currency} billing currency yet.
            </p>
          ) : (
            <HostedPayment order={o} />
          )
        ) : (
          unpaid && (
            <section className="surface payment-simulator">
              <h3>Local payment simulator</h3>
              <p>
                No real funds move. Stock reservation expires{" "}
                {localDate(o.reservationUntil)}.
              </p>
              <Primary
                onClick={() =>
                  void send({
                    action: "payment",
                    orderId: o.id,
                    eventId: successEvent,
                    result: "success",
                  })
                }
              >
                Simulate successful payment · {invoiceMoney(billing.total)}
              </Primary>
              <div className="inline-links">
                <button
                  onClick={() =>
                    void send({
                      action: "payment",
                      orderId: o.id,
                      eventId: "failure-" + crypto.randomUUID(),
                      result: "failure",
                    })
                  }
                >
                  Test payment failure
                </button>
                <button
                  onClick={() =>
                    void send({
                      action: "payment",
                      orderId: o.id,
                      eventId: "delayed-" + crypto.randomUUID(),
                      result: "delayed",
                    })
                  }
                >
                  Test delayed confirmation
                </button>
                <button
                  onClick={() =>
                    void send({ action: "cancelOrder", orderId: o.id })
                  }
                >
                  Cancel reservation
                </button>
              </div>
            </section>
          )
        )}
        {!unpaid &&
          ["paid", "delivered", "partially_refunded"].includes(o.status) && (
            <section className="surface order-progress">
              <div className="between">
                <h3>Your delivery</h3>
                <b>
                  {
                    o.packages.filter((p) =>
                      [
                        "collected",
                        "hub_received",
                        "consolidated",
                        "dispatched",
                        "delivered",
                      ].includes(p.status),
                    ).length
                  }
                  /{o.packages.length} collected
                </b>
              </div>
              <p>
                {o.deliveryMode} · {o.city} · Estimated 2–5 days after payment
              </p>
              <ol className="timeline">
                {[
                  "Payment confirmed",
                  "Sellers prepare exact variants",
                  "Collected from sellers",
                  "Checked at hub",
                  "Consolidated & dispatched",
                  "Receipt acknowledged",
                ].map((s, i) => (
                  <li
                    className={
                      i === 0 ||
                      (i === 1 &&
                        o.lines.every(
                          (l) => !["reserved", "paid"].includes(l.status),
                        )) ||
                      (i === 2 &&
                        o.packages.every((p) =>
                          p.scans.some((s) => s.kind === "collected"),
                        )) ||
                      (i === 3 &&
                        o.packages.every((p) =>
                          p.scans.some((s) => s.kind === "hub_received"),
                        )) ||
                      (i === 4 &&
                        o.packages.every((p) =>
                          ["dispatched", "delivered"].includes(p.status),
                        )) ||
                      (i === 5 && o.status === "delivered")
                        ? "complete"
                        : ""
                    }
                    key={s}
                  >
                    <span />
                    {s}
                  </li>
                ))}
              </ol>
              {o.packages.map((p) => (
                <div className="parcel-status" key={p.id}>
                  <span>
                    {data.vendors.find((v) => v.id === p.vendorId)?.name} ·{" "}
                    {p.id}
                  </span>
                  <Status>{p.status.replaceAll("_", " ")}</Status>
                  {p.exception && (
                    <p role="alert">
                      Exception: {p.exception.replaceAll("_", " ")}. Request
                      platform support below.
                    </p>
                  )}
                </div>
              ))}
              {["paid", "partially_refunded"].includes(o.status) && (
                <button className="secondary" onClick={() => setReceipt(true)}>
                  Acknowledge delivery
                  <Package size={17} />
                </button>
              )}
              <p className="small-note">
                Demo receipt code: {code}. Confirmation proves receipt only.
              </p>
            </section>
          )}
        <div className="order-lines">
          {o.lines.map((l) => {
            const dispute = data.disputes.find((d) => d.lineId === l.id);
            return (
              <section className="order-line" key={l.id}>
                <img src={l.snapshot.image} alt={l.snapshot.name} />
                <div>
                  <div className="piece-heading">
                    <h3>{l.snapshot.name}</h3>
                    <b>{money(l.amount)}</b>
                  </div>
                  <p>
                    {l.snapshot.size} · {l.snapshot.colour} · Qty{" "}
                    {l.snapshot.quantity}
                  </p>
                  <p className="small-note">
                    {l.snapshot.vendorName} · agreement{" "}
                    {l.snapshot.policyVersion}
                  </p>
                  <Status>{l.status}</Status>
                  {l.status === "unavailable" && (
                    <div className="change-alert">
                      <p>
                        This piece is unavailable. Approve a {money(l.amount)}{" "}
                        merchandise refund and continue with the other pieces.
                        No substitute will be chosen. Delivery is retained for
                        the remaining basket, or refunded if no pieces remain.
                      </p>
                      <button
                        className="secondary"
                        onClick={() =>
                          void send({ action: "approvePartial", lineId: l.id })
                        }
                      >
                        Approve partial fulfilment & refund
                      </button>
                    </div>
                  )}
                  <details>
                    <summary>Agreed measurements & variant</summary>
                    <p>{l.snapshot.chart}</p>
                    <p>
                      Version {l.snapshot.version}; changes need your approval.
                    </p>
                  </details>
                  {l.status === "delivered" && !dispute && (
                    <button className="text-button" onClick={() => setClaim(l)}>
                      Report an item issue / request exchange
                    </button>
                  )}
                  {dispute && (
                    <div className="case-summary">
                      <b>
                        {dispute.kind} · {dispute.status}
                      </b>
                      <p>
                        {dispute.outcome ||
                          "Only this piece is held for review."}
                      </p>
                      {dispute.history.map((h, i) => (
                        <p className="small-note" key={i}>
                          {h.action} · {localDate(h.at)}
                        </p>
                      ))}
                      {dispute.status === "resolved" && (
                        <button
                          className="text-button"
                          onClick={() =>
                            void send({
                              action: "resolveDispute",
                              id: dispute.id,
                              outcome: "Appeal",
                              reason: "Please review the item decision again.",
                            })
                          }
                        >
                          Appeal decision
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
        <div className="cost-breakdown">
          <p>
            <span>Merchandise</span>
            <b>{invoiceMoney(billing.subtotal)}</b>
          </p>
          <p>
            <span>Delivery</span>
            <b>{invoiceMoney(billing.delivery)}</b>
          </p>
          <p className="grand-total">
            <span>Total paid / payable · {billing.currency}</span>
            <b data-testid="invoice-total">{invoiceMoney(billing.total)}</b>
          </p>
        </div>
        <div className="inline-links">
          {!data.serviceFlags?.payments && !o.paymentProvider && (
            <button
              onClick={() =>
                void send({
                  action: "payment",
                  orderId: o.id,
                  eventId: successEvent,
                  result: "success",
                })
              }
            >
              Replay payment event
            </button>
          )}
          <button
            onClick={() =>
              void send({
                action: "ticket",
                type: "Support",
                targetId: o.id,
                reason: "Please help me with this order.",
              })
            }
          >
            Get platform support
          </button>
          <button onClick={() => go("/profile")}>
            Switch demo role in Profile
          </button>
        </div>
      </div>
      {receipt && (
        <Modal title="Confirm receipt" onClose={() => setReceipt(false)}>
          <p>
            Use the one-time receipt code only after the packages arrive. You
            can still report item issues.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await send({
                  action: "receive",
                  orderId: o.id,
                  code: String(f.get("code")),
                })
              )
                setReceipt(false);
            }}
          >
            <Field label="Receipt code">
              <input name="code" placeholder={code} required />
            </Field>
            <Primary type="submit">I have received my packages</Primary>
          </form>
        </Modal>
      )}
      {claim && (
        <Modal
          title={"Issue with " + claim.snapshot.name}
          onClose={() => setClaim(null)}
        >
          <p className="small-note">
            Ordered: {claim.snapshot.size} · {claim.snapshot.colour}. The saved
            chart is part of your order record.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await send({
                  action: "dispute",
                  lineId: claim.id,
                  kind: f.get("kind") as "Wrong size label",
                  evidence: String(f.get("evidence")),
                })
              )
                setClaim(null);
            }}
          >
            <Field label="What happened?">
              <select name="kind">
                {[
                  "Wrong size label",
                  "Inaccurate size chart",
                  "Different product",
                  "Suspected counterfeit",
                  "Damaged",
                  "Fit exchange",
                ].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </Field>
            <Field label="Evidence and delivered size label">
              <textarea
                name="evidence"
                required
                minLength={8}
                placeholder="For example: ordered EU 42, label says EU 40. Describe the item evidence."
              />
            </Field>
            <p className="small-note">
              A correctly supplied size that does not fit uses the fit-exchange
              route. Demo buyer-paid exchange logistics may apply.
            </p>
            <Primary type="submit">Open an item case</Primary>
          </form>
        </Modal>
      )}
    </>
  );
}
export function Activity() {
  const { localDate } = useMarket();
  const { data, send, go, refresh } = useApp();
  return (
    <>
      <Header title="Activity" back>
        <IconButton label="Refresh activity" onClick={() => void refresh()}>
          <RefreshCw size={20} />
        </IconButton>
      </Header>
      <div className="page-scroll padded">
        <div className="activity-actions">
          <button className="chip" onClick={() => go("/requests")}>
            Fit requests
            <ArrowUpRight size={14} />
          </button>
          <button className="chip" onClick={() => go("/orders")}>
            Orders
            <ArrowUpRight size={14} />
          </button>
          <button
            className="text-button"
            onClick={() => void send({ action: "noticeRead" })}
          >
            Mark all read
          </button>
        </div>
        {data.notices.length ? (
          data.notices.map((n) => (
            <button
              key={n.id}
              className={"notice-row " + (!n.read ? "unread" : "")}
              onClick={() => go(n.href)}
            >
              <Bell size={21} />
              <span>
                <b>{n.title}</b>
                <p>{n.detail}</p>
                <small>{localDate(n.createdAt)}</small>
              </span>
              <ChevronRight size={17} />
            </button>
          ))
        ) : (
          <Empty
            title="You’re all caught up"
            detail="Matches, offer expiries and order updates will appear here."
          />
        )}
        {data.tickets.length > 0 && (
          <section className="surface">
            <h3>Your support requests</h3>
            {data.tickets.map((t) => (
              <div className="ticket-row" key={t.id}>
                <b>{t.type}</b>
                <Status>{t.status}</Status>
                <p>{t.reason}</p>
              </div>
            ))}
          </section>
        )}
      </div>
    </>
  );
}
