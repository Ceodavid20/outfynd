import { NextRequest } from "next/server";
import {
  actor,
  currentPortal,
  errorResponse,
  market,
  originGuard,
  rateLimit,
} from "../../../lib/market";
import { DomainError } from "@outfynd/domain/server";
import { checkoutQuoteSchema } from "../../../../../packages/domain/src/contracts";
import { exchangeRate } from "../../../../../packages/domain/src/exchange-rates";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    originGuard(request);
    if (currentPortal() !== "shopper")
      throw new DomainError("Checkout is unavailable on this website.", 403);
    const m = market(),
      user = m.auth(actor(request), ["buyer", "creator"]);
    rateLimit("checkout-quote:" + user.id, 12);
    const text = await request.text();
    if (text.length > 2000) throw new DomainError("Request is too large.", 413);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      throw new DomainError("Check the submitted fields.");
    }
    const parsed = checkoutQuoteSchema.safeParse(body);
    if (!parsed.success)
      throw new DomainError("Check the currency and delivery location.");
    const rate = await exchangeRate(m.store, parsed.data.currency);
    if (!rate)
      throw new DomainError(
        "No recent rate is available for this currency. Try again or choose the listing currency.",
        409,
      );
    const quote = m.createCheckoutQuote(user, parsed.data, rate);
    return Response.json(quote, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
