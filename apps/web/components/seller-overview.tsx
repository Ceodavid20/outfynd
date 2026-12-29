"use client";
import {
  ArrowUpRight,
  Boxes,
  ClipboardList,
  Package,
  Plus,
  Wallet,
} from "lucide-react";
import { type Vendor, type Product, type OrderLine } from "@outfynd/domain";
import { useApp } from "./context";
import { useMarket } from "./market-context";
import { Status } from "./ui";

export default function SellerOverview({
  vendor,
  products,
  lines,
  open,
  create,
}: {
  vendor: Vendor;
  products: Product[];
  lines: OrderLine[];
  open: (tab: string) => void;
  create: () => void;
}) {
  const { data } = useApp();
  const { money } = useMarket();
  const paid = lines.filter((line) => line.status === "paid");
  const ready = lines.filter((line) => line.status === "ready");
  const requests = data.requests.filter((request) => request.status === "open");
  const low = products
    .flatMap((product) => product.variants)
    .filter((variant) => variant.stock - variant.reserved <= 2);
  const metrics = [
    [
      "Available variants",
      String(
        products.reduce(
          (count, product) =>
            count +
            product.variants.filter(
              (variant) => variant.stock > variant.reserved,
            ).length,
          0,
        ),
      ),
    ],
    ["Open item tasks", String(paid.length + ready.length)],
    [
      "Pending vendor earnings",
      money(
        lines
          .filter((line) => !line.settledAt && line.status !== "refunded")
          .reduce((sum, line) => sum + line.vendorPayable, 0),
      ),
    ],
    [
      "Eligible for payout",
      money(
        data.payouts
          .filter((payout) => payout.status === "eligible")
          .reduce((sum, payout) => sum + payout.amount, 0),
      ),
    ],
  ];
  return (
    <div className="studio-overview">
      <div className="dashboard-heading">
        <div>
          <h3>Keep things moving.</h3>
          <p>
            {paid.length
              ? `${paid.length} paid ${paid.length === 1 ? "piece needs" : "pieces need"} preparation.`
              : "Your next steps, all in one place."}
          </p>
        </div>
        <button
          className="primary"
          disabled={vendor.status !== "approved"}
          onClick={create}
        >
          <Plus size={17} />
          List product
        </button>
      </div>
      <div className="metric-grid">
        {metrics.map(([label, value]) => (
          <div className="metric" key={label}>
            <span>{label}</span>
            <b>{value}</b>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="surface dashboard-priorities">
          <div className="between">
            <h3>Your work queue</h3>
            <span className="eyebrow">UP NEXT</span>
          </div>
          <div className="dashboard-action-grid">
            {[
              {
                title: "Prepare paid pieces",
                value: paid.length,
                detail: "Confirm each ordered variant",
                icon: Package,
                tab: "Fulfilment",
              },
              {
                title: "Buyer requests",
                value: requests.length,
                detail: "Review relevant fit requests",
                icon: ClipboardList,
                tab: "Requests",
              },
              {
                title: "Low-stock variants",
                value: low.length,
                detail: "Two or fewer units available",
                icon: Boxes,
                tab: "Inventory",
              },
            ].map((action) => (
              <button key={action.title} onClick={() => open(action.tab)}>
                <action.icon size={18} />
                <b>{action.value}</b>
                <span>{action.title}</span>
                <small>{action.detail}</small>
                <ArrowUpRight size={15} />
              </button>
            ))}
          </div>
          <div className="dashboard-section-label">
            <h4>Awaiting preparation</h4>
            <button onClick={() => open("Fulfilment")}>
              View fulfilment
              <ArrowUpRight size={14} />
            </button>
          </div>
          {paid.length ? (
            <div className="dashboard-order-list">
              {paid.slice(0, 4).map((line) => (
                <button key={line.id} onClick={() => open("Fulfilment")}>
                  <img src={line.snapshot.image} alt="" />
                  <span>
                    <b>{line.snapshot.name}</b>
                    <small>
                      {line.snapshot.size} · Qty {line.snapshot.quantity}
                    </small>
                  </span>
                  <Status>Paid</Status>
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
          ) : (
            <p className="dashboard-clear">
              No paid pieces are waiting for preparation. New tasks appear after
              payment is confirmed.
            </p>
          )}
        </section>
        <aside className="dashboard-side" aria-label="Store actions and status">
          <section className="surface">
            <h3>Quick actions</h3>
            <div className="task-shortcuts">
              <button onClick={() => open("Inventory")}>
                <Boxes size={18} />
                Manage inventory
                <ArrowUpRight size={15} />
              </button>
              <button onClick={() => open("Requests")}>
                <ClipboardList size={18} />
                Review requests
                <ArrowUpRight size={15} />
              </button>
              <button onClick={() => open("Payouts")}>
                <Wallet size={18} />
                View payouts
                <ArrowUpRight size={15} />
              </button>
            </div>
          </section>
          <section className="surface dashboard-store">
            <div className="between">
              <h3>Store status</h3>
              <Status>{vendor.status}</Status>
            </div>
            <p>{vendor.name}</p>
            <span className="small-note">
              {vendor.tier} · {vendor.completed} synthetic completed deliveries
              in this demo profile.
            </span>
            <details>
              <summary>Trust level and order limits</summary>
              <p>
                Trust progression requires delivery, reliability and dispute
                review. A paid plan cannot buy a badge.
              </p>
              <p className="small-note">
                New: 3 open orders / {money(10000000)} · Established: 15 /{" "}
                {money(50000000)} · Trusted: 50 / {money(200000000)} · Elite:
                individual review.
              </p>
            </details>
            <button className="text-button" onClick={() => open("Application")}>
              View application
              <ArrowUpRight size={14} />
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}
