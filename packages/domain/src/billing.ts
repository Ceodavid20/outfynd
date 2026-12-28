import { accountingCurrency } from "./international";
import type { Order } from "./index";

export type BillingSnapshot = {
  currency: string;
  subtotal: number;
  delivery: number;
  total: number;
  sourceCurrency: string;
  sourceTotal: number;
  rate: number;
  rateDate: string;
  quotedAt: string;
  quoteId: string;
  mode: "demo-reference";
};
export type CheckoutQuote = BillingSnapshot & {
  savedAddressId?: string;
  addressVersion?: number;
  id: string;
  country: string;
  city: string;
  deliveryMode: "consolidated" | "split" | "station";
  sourceSubtotal: number;
  sourceDelivery: number;
  expiresAt: string;
};
export function orderBilling(
  order: Pick<
    Order,
    "currency" | "subtotal" | "delivery" | "total" | "billing"
  >,
) {
  return (
    order.billing || {
      currency: order.currency || accountingCurrency,
      subtotal: order.subtotal,
      delivery: order.delivery,
      total: order.total,
    }
  );
}
