"use client";
import { useMarket } from "../../web/components/market-context";
import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, CheckCircle2, PlugZap, RefreshCw } from "lucide-react";
import { type Bootstrap } from "@outfynd/domain";
import type { ServiceCommand } from "../../../packages/domain/src/services/commands";
import type {
  ServicesSnapshot,
  DeliveryQuote,
} from "../../../packages/domain/src/services/client";
import { serviceRequest } from "../../web/components/service-request";

const dashboards: Record<string, string> = {
  OPay: "https://merchant.opaycheckout.com/",
  Paystack: "https://dashboard.paystack.com/",
  Dojah: "https://app.dojah.io/",
  Resend: "https://resend.com/",
  Termii: "https://accounts.termii.com/",
  Shipbubble: "https://app.shipbubble.com/",
};
const names: Record<string, string> = {
  payments: "Payments",
  payouts: "Seller payouts",
  verification: "Seller verification",
  email: "Email",
  sms: "SMS",
  delivery: "Delivery",
};

export default function ConnectedServices({ data }: { data: Bootstrap }) {
  const { money } = useMarket();
  const [snapshot, setSnapshot] = useState<ServicesSnapshot>(),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false),
    [quote, setQuote] = useState<DeliveryQuote>();
  const parcels = data.orders.flatMap((order) =>
    order.packages
      .filter((parcel) => parcel.status === "consolidated")
      .map((parcel) => ({ ...parcel, order })),
  );
  const [parcelId, setParcelId] = useState("");
  const selectedParcel = parcels.find((parcel) => parcel.id === parcelId);
  const admin = data.user?.role === "admin";
  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/services", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setSnapshot(result);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not load service connections.",
      );
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const send = async <T,>(command: ServiceCommand) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await serviceRequest<T>(command);
      await load();
      return result;
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "The provider request could not complete.",
      );
      await load();
    } finally {
      setBusy(false);
    }
  };
  const available = (name: string) =>
    !!snapshot?.services.find((service) => service.name === name)?.available;
  const verification = snapshot?.operations.find(
    (op) => op.kind === "verification",
  );
  return (
    <div className="connected-services">
      <section className="surface services-intro">
        <PlugZap size={26} />
        <div>
          <h2>
            {admin ? "Your marketplace connections" : "Verify your business"}
          </h2>
          <p>
            {admin
              ? "Connect the services behind every payment, seller check, message and delivery."
              : "Complete hosted identity checks and prepare your reviewed payout destination."}
          </p>
        </div>
        <span className="status">
          {snapshot?.environment === "test"
            ? "Provider testing"
            : snapshot?.environment === "live"
              ? "Live activation blocked"
              : "Not connected"}
        </span>
      </section>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="surface" role="status">
          {message}
        </p>
      )}
      {!snapshot && !error && <p role="status">Loading connections…</p>}
      {admin && (
        <div className="services-grid">
          {snapshot?.services.map((service) => (
            <section className="surface service-card" key={service.name}>
              <div className="between">
                <span className="eyebrow">{service.provider}</span>
                {service.available ? (
                  <CheckCircle2 size={19} />
                ) : (
                  <PlugZap size={19} />
                )}
              </div>
              <h3>{names[service.name]}</h3>
              <span className="status">
                {service.available ? "Ready for testing" : "Setup required"}
              </span>
              <p>{service.detail}</p>
              {!!service.missing.length && (
                <p className="service-missing">
                  Required server settings: {service.missing.join(", ")}
                </p>
              )}
              <a
                href={dashboards[service.provider]}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open {service.provider} <ArrowUpRight size={15} />
              </a>
            </section>
          ))}
        </div>
      )}
      {!admin && (
        <>
          <section className="surface services-form">
            <h3>Identity verification</h3>
            <p>
              Dojah hosts the ID and selfie screens. Outfynd keeps the session
              reference and required-check results. Your application still needs
              platform review.
            </p>
            <p className="small-note">
              Provider test mode: use Dojah’s sandbox identities.
            </p>
            <label className="service-consent">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              I consent to sending my verification details directly to Dojah for
              identity and selfie checks.
            </label>
            <button
              className="primary"
              disabled={busy || !consent || !available("verification")}
              onClick={async () => {
                const result = await send<{ url?: string; status: string }>({
                  action: "startVerification",
                  consent: true,
                });
                if (result?.url) window.location.assign(result.url);
              }}
            >
              Continue to Dojah <ArrowUpRight size={18} />
            </button>
            {verification && (
              <>
                <p>
                  Verification:{" "}
                  {verification.status === "succeeded"
                    ? "Required provider test checks passed. Platform review is still required."
                    : verification.status}
                </p>
                <button
                  className="secondary"
                  disabled={busy || !available("verification")}
                  onClick={() =>
                    void send({
                      action: "checkVerification",
                      operationId: verification.id,
                    })
                  }
                >
                  Check verification status
                </button>
              </>
            )}
            {!available("verification") && (
              <p className="muted">Provider verification is being set up.</p>
            )}
          </section>
          <form
            className="surface services-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget,
                values = new FormData(form);
              const result = await send({
                action: "setDestination",
                accountNumber: String(values.get("accountNumber")),
                bankCode: String(values.get("bankCode")),
                consent: true,
              });
              if (result) {
                form.reset();
                setMessage(
                  "Test payout account resolved. Platform review is required before a transfer.",
                );
              }
            }}
          >
            <h3>Payout destination</h3>
            <p>
              Resolve a Paystack test bank account. Outfynd stores its recipient
              reference and last four digits; staff must review the destination
              before any test transfer.
            </p>
            <label>
              Bank code
              <input
                name="bankCode"
                inputMode="numeric"
                pattern="[0-9]{3,6}"
                required
                autoComplete="off"
              />
            </label>
            <label>
              Test account number
              <input
                name="accountNumber"
                inputMode="numeric"
                pattern="[0-9]{10}"
                maxLength={10}
                required
                autoComplete="off"
              />
            </label>
            <label className="service-consent">
              <input type="checkbox" required />I authorise Paystack to resolve
              this test payout account.
            </label>
            <button
              className="primary"
              disabled={busy || !available("payouts")}
            >
              Verify test payout account
            </button>
          </form>
        </>
      )}
      {!!snapshot?.destinations.length && (
        <section className="surface services-form">
          <h3>
            {admin ? "Payout destination reviews" : "Your payout destination"}
          </h3>
          {snapshot.destinations.map((destination) => (
            <article className="service-row" key={destination.owner_id}>
              <div>
                <b>{destination.account_name}</b>
                <p>
                  Bank {destination.bank_code} · •••• {destination.last4} ·{" "}
                  {destination.status}
                </p>
              </div>
              {admin && destination.status === "review" && (
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    void send({
                      action: "approveDestination",
                      ownerId: destination.owner_id,
                    })
                  }
                >
                  Approve test destination
                </button>
              )}
            </article>
          ))}
        </section>
      )}
      {admin && (
        <>
          <section className="surface services-form">
            <h3>Test notifications</h3>
            <p>
              Send a fixed test message to the approved recipient in your server
              settings. Provider acceptance is recorded separately from
              delivery. SMS may use account credit.
            </p>
            <div className="inline-links">
              <button
                className="secondary"
                disabled={busy || !available("email")}
                onClick={async () => {
                  const result = await send({
                    action: "testMessage",
                    channel: "email",
                    key: crypto.randomUUID(),
                  });
                  if (result)
                    setMessage(
                      "The email request was accepted. Check your provider’s delivery report.",
                    );
                }}
              >
                Send test email
              </button>
              <button
                className="secondary"
                disabled={busy || !available("sms")}
                onClick={async () => {
                  const result = await send({
                    action: "testMessage",
                    channel: "sms",
                    key: crypto.randomUUID(),
                  });
                  if (result)
                    setMessage(
                      "The SMS request was accepted. Check your provider’s delivery report.",
                    );
                }}
              >
                Send test SMS
              </button>
            </div>
          </section>
          <section className="surface services-form">
            <h3>Eligible seller transfers</h3>
            <p>
              Only existing eligible payouts with a reviewed provider
              destination can start a Paystack test transfer. Dispute holds
              still apply.
            </p>
            {data.payouts
              .filter((payout) =>
                ["eligible", "submitted"].includes(payout.status),
              )
              .map((payout) => (
                <article className="service-row" key={payout.id}>
                  <div>
                    <b>{money(payout.amount)}</b>
                    <p>{payout.id}</p>
                  </div>
                  <button
                    className="secondary"
                    disabled={busy || !available("payouts")}
                    onClick={() =>
                      void send({ action: "startPayout", payoutId: payout.id })
                    }
                  >
                    Start test transfer
                  </button>
                </article>
              ))}
            {!data.payouts.some((payout) =>
              ["eligible", "submitted"].includes(payout.status),
            ) && (
              <p className="muted">
                Eligible payouts will appear after delivery and the return
                window.
              </p>
            )}
          </section>
          <form
            className="surface services-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const result = await send<DeliveryQuote>({
                action: "quoteShipment",
                packageId: parcelId,
                key: crypto.randomUUID(),
                senderAddressCode: Number(form.get("sender")),
                receiverAddressCode: Number(form.get("receiver")),
                categoryId: Number(form.get("category")),
                pickupDate: String(form.get("pickup")),
                dimensions: {
                  length: Number(form.get("length")),
                  width: Number(form.get("width")),
                  height: Number(form.get("height")),
                },
                weights: (selectedParcel?.lines || []).map((lineId) => ({
                  lineId,
                  weightKg: Number(form.get("weight-" + lineId)),
                })),
              });
              setQuote(result);
            }}
          >
            <h3>Carrier delivery</h3>
            <p>
              Quote a paid, consolidated parcel using Shipbubble-validated
              address codes and measured dimensions. Booking stays in the
              provider’s test environment and does not change the buyer’s paid
              delivery total.
            </p>
            <label>
              Consolidated parcel
              <select
                value={parcelId}
                required
                onChange={(e) => {
                  setParcelId(e.target.value);
                  setQuote(undefined);
                }}
              >
                <option value="">Choose a parcel</option>
                {parcels.map((parcel) => (
                  <option key={parcel.id} value={parcel.id}>
                    {parcel.id}
                  </option>
                ))}
              </select>
            </label>
            {selectedParcel && (
              <>
                <div className="services-fields">
                  <label>
                    Pickup address code
                    <input name="sender" type="number" min="1" required />
                  </label>
                  <label>
                    Delivery address code
                    <input name="receiver" type="number" min="1" required />
                  </label>
                  <label>
                    Package category ID
                    <input name="category" type="number" min="1" required />
                  </label>
                  <label>
                    Pickup date
                    <input name="pickup" type="date" required />
                  </label>
                </div>
                <div className="services-fields">
                  {["length", "width", "height"].map((dimension) => (
                    <label key={dimension}>
                      {dimension} (cm)
                      <input
                        name={dimension}
                        type="number"
                        min="0.1"
                        max="300"
                        step="0.1"
                        required
                      />
                    </label>
                  ))}
                </div>
                {selectedParcel.lines.map((lineId) => (
                  <label key={lineId}>
                    {
                      selectedParcel.order.lines.find(
                        (line) => line.id === lineId,
                      )?.snapshot.name
                    }
                    : unit weight (kg)
                    <input
                      name={"weight-" + lineId}
                      type="number"
                      min="0.001"
                      step="0.001"
                      required
                    />
                  </label>
                ))}
              </>
            )}
            <button
              className="secondary"
              disabled={busy || !selectedParcel || !available("delivery")}
            >
              Get carrier test quotes
            </button>
          </form>
          {quote?.quote && (
            <section className="surface services-form">
              <h3>Review carrier quotes</h3>
              {quote.quote.rates.map((rate) => (
                <article
                  className="service-row"
                  key={rate.courierId + rate.serviceCode}
                >
                  <div>
                    <b>
                      {rate.courier} · {money(rate.amount)}
                    </b>
                    <p>{rate.eta}</p>
                  </div>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      void send({
                        action: "bookShipment",
                        quoteId: quote.id,
                        serviceCode: rate.serviceCode,
                        courierId: rate.courierId,
                        expectedAmount: rate.amount,
                      })
                    }
                  >
                    Book test shipment
                  </button>
                </article>
              ))}
            </section>
          )}
        </>
      )}
      <section className="surface services-form">
        <div className="between">
          <h3>Provider activity</h3>
          <button
            className="icon-button"
            aria-label="Refresh provider activity"
            disabled={busy}
            onClick={() => void load()}
          >
            <RefreshCw size={18} />
          </button>
        </div>
        {snapshot?.operations.length ? (
          snapshot.operations.map((operation) => (
            <article className="service-row" key={operation.id}>
              <div>
                <b>
                  {operation.kind} · {operation.status}
                </b>
                <p>{operation.subjectId}</p>
                {operation.error && (
                  <p className="form-error">{operation.error}</p>
                )}
              </div>
              {admin &&
                operation.kind === "payout" &&
                operation.status !== "succeeded" && (
                  <button
                    className="secondary"
                    disabled={busy || !available("payouts")}
                    onClick={() =>
                      void send({
                        action: "checkPayout",
                        operationId: operation.id,
                      })
                    }
                  >
                    Check transfer
                  </button>
                )}
            </article>
          ))
        ) : (
          <p className="muted">
            Provider operations will appear here when you start testing.
          </p>
        )}
      </section>
    </div>
  );
}
