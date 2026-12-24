import { NextRequest } from "next/server";
import { market } from "../../../lib/market";
import {
  accountingCurrency,
  validCountry,
  countries,
} from "../../../../../packages/domain/src/international";
import { exchangeRate } from "../../../../../packages/domain/src/exchange-rates";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const currency =
    request.nextUrl.searchParams.get("currency") || accountingCurrency;
  if (
    !Object.values(countries).some((country) => country.currency === currency)
  )
    return Response.json(
      { error: "Choose a supported currency." },
      { status: 400 },
    );
  const edge =
    request.headers.get("x-vercel-ip-country") ||
    request.headers.get("cf-ipcountry");
  const detectedCountry =
    edge && validCountry(edge.toUpperCase()) ? edge.toUpperCase() : undefined;
  const rate = await exchangeRate(market().store, currency);
  return Response.json(
    { accountingCurrency, detectedCountry, rate },
    { headers: { "Cache-Control": "no-store" } },
  );
}
