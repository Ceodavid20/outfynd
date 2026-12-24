"use client";
import { useMarket } from "./market-context";
import { PriceNote } from "./market-provider";
import { useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { type Order } from "@outfynd/domain";
import { useApp } from "./context";
import { serviceRequest } from "./service-request";

export default function HostedPayment({ order }: { order: Order }) {
  const { sourceMoney } = useMarket();
  const { refresh, data } = useApp();
  const provider =
    order.paymentProvider === "paystack-test"
      ? "Paystack"
      : order.paymentProvider === "opay-test"
        ? "OPay"
        : data.serviceFlags?.paymentProvider === "paystack"
          ? "Paystack"
          : "OPay";
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const act = async (start: boolean) => {
    setBusy(true);
    setMessage("");
    try {
      const result = await serviceRequest<{
        url?: string;
        status: string;
        error?: string;
      }>({
        action: start ? "startPayment" : "checkPayment",
        orderId: order.id,
      });
      if (start && result.url) window.location.assign(result.url);
      else {
        setMessage(
          result.error ||
            (result.status === "succeeded"
              ? `Your ${provider} test payment is confirmed.`
              : "Provider status: " +
                result.status +
                ". No fulfilment is released until the server confirms payment."),
        );
        await refresh();
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not contact the payment provider.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="surface provider-payment">
      <span className="eyebrow">{provider.toUpperCase()} TEST CHECKOUT</span>
      <h3>Complete your payment securely</h3>
      <p>
        You’ll continue to {provider}’s test checkout. Use provider test payment
        details. No real money is charged.
      </p>
      <button
        className="primary"
        disabled={busy}
        onClick={() => void act(true)}
      >
        Continue to {provider} · {order.currency || "NGN"}{" "}
        {sourceMoney(order.total)} <ExternalLink size={17} />
      </button>
      <PriceNote total={order.total} />
      <button
        className="secondary"
        disabled={busy}
        onClick={() => void act(false)}
      >
        <RefreshCw size={17} /> Check payment status
      </button>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
