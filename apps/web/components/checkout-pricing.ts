"use client";
import { useEffect, useState } from "react";
import type { BagItem, CheckoutQuote } from "@outfynd/domain";

export function useCheckoutQuote(input: {
  bag: BagItem[];
  country: string;
  city: string;
  deliveryMode: string;
  currency: string;
  savedAddressId?: string;
  addressVersion?: number;
  addressText?: string;
}) {
  const key = JSON.stringify(input);
  const [result, setResult] = useState<{
    key: string;
    quote: CheckoutQuote;
    receivedAt: number;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ key: string; message: string } | null>(
    null,
  );
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!result) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [result]);
  const expiresIn = result
    ? Date.parse(result.quote.expiresAt) - Date.parse(result.quote.quotedAt)
    : 0;
  const matches = result?.key === key;
  const quote =
    matches && now - result.receivedAt < expiresIn ? result.quote : null;
  async function refresh() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/checkout-quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country: input.country,
          city: input.city,
          deliveryMode: input.deliveryMode,
          currency: input.currency,
          savedAddressId: input.savedAddressId,
          addressVersion: input.addressVersion,
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        if (response.status === 409) setResult(null);
        throw new Error(body.error || "Could not confirm your checkout total.");
      }
      const receivedAt = Date.now();
      setNow(receivedAt);
      setResult({ key, quote: body, receivedAt });
    } catch (error) {
      setError({
        key,
        message:
          error instanceof Error
            ? error.message
            : "Could not confirm your checkout total. Try again.",
      });
    } finally {
      setPending(false);
    }
  }
  return {
    quote,
    pending,
    error: error?.key === key ? error.message : null,
    expired: matches && !quote,
    refresh,
  };
}
