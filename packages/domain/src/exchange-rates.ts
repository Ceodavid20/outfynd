import { z } from "zod";
import { Store, parse, json } from "./database";
import {
  accountingCurrency,
  countries,
  type ExchangeRate,
} from "./international";

const allowed = new Set(
  Object.values(countries).map((country) => country.currency),
);
const rows = z
  .array(
    z.object({
      base: z.literal(accountingCurrency),
      quote: z.string(),
      rate: z.number().positive().finite().max(1e12),
      date: z.iso.date(),
    }),
  )
  .max(300);
type CacheEntry = { value?: ExchangeRate; attemptedAt: string };
const pending = new WeakMap<Store, Map<string, Promise<ExchangeRate | null>>>();
export async function exchangeRate(
  store: Store,
  currency: string,
  fetcher: typeof fetch = fetch,
  now = new Date(),
): Promise<ExchangeRate | null> {
  if (!allowed.has(currency)) throw new Error("Unsupported currency.");
  if (currency === accountingCurrency)
    return {
      base: accountingCurrency,
      quote: currency,
      rate: 1,
      date: now.toISOString().slice(0, 10),
      fetchedAt: now.toISOString(),
    };
  const cached = store.get<{ data: string }>(
    "SELECT data FROM exchange_rates WHERE currency=?",
    currency,
  );
  const entry = cached ? parse<CacheEntry>(cached.data) : undefined;
  const fresh =
    entry?.value &&
    now.getTime() - Date.parse(entry.value.fetchedAt) < 6 * 3600000;
  const usable =
    entry?.value && now.getTime() - Date.parse(entry.value.date) < 7 * 86400000;
  if (fresh && usable) return entry!.value!;
  if (entry && now.getTime() - Date.parse(entry.attemptedAt) < 15 * 60000)
    return usable ? { ...entry.value!, stale: true } : null;
  // Browser tests never make external requests; they inject reference quotes.
  if (process.env.OUTFYND_E2E === "1" && fetcher === fetch) return null;
  let requests = pending.get(store);
  if (!requests) {
    requests = new Map();
    pending.set(store, requests);
  }
  const running = requests.get(currency);
  if (running) return running;
  const request = (async () => {
    let value = entry?.value;
    try {
      const response = await fetcher(
        `https://api.frankfurter.dev/v2/rates?base=${accountingCurrency}&quotes=${currency}`,
        {
          signal: AbortSignal.timeout(6000),
          headers: { Accept: "application/json" },
        },
      );
      if (!response.ok)
        throw new Error("Exchange rates are temporarily unavailable.");
      const result = rows
        .parse(await response.json())
        .find((row) => row.quote === currency);
      if (
        !result ||
        Date.parse(result.date) > now.getTime() + 86400000 ||
        now.getTime() - Date.parse(result.date) > 7 * 86400000
      )
        throw new Error("No recent reference rate.");
      value = { ...result, fetchedAt: now.toISOString() };
    } catch {
      /* Keep a dated, bounded cached quote; never invent a rate. */
    }
    store.run(
      "INSERT INTO exchange_rates(currency,data) VALUES(?,?) ON CONFLICT(currency) DO UPDATE SET data=excluded.data",
      currency,
      json({ value, attemptedAt: now.toISOString() }),
    );
    return value && now.getTime() - Date.parse(value.date) < 7 * 86400000
      ? { ...value, stale: value === entry?.value }
      : null;
  })();
  requests.set(currency, request);
  try {
    return await request;
  } finally {
    requests.delete(currency);
  }
}
