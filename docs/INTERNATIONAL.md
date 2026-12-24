# International settings

outfynd's brand and primary flows are country-neutral. The original catalogue locations are synthetic fixtures, not a launch-country restriction.

Country, display currency and time zone are shared throughout each website. The globe control opens preferences, also available on the shopper Profile and seller sign-in/workspace. Saved preferences take priority. Otherwise the browser time zone and locale provide the initial country; valid Vercel/Cloudflare country headers can refine it when deployed. No GPS permission or separate IP-lookup service is used. Preferences persist in the current website's local storage.

Country/currency associations and time-zone mappings derive from Unicode CLDR 49, dated 24 December 2026. Country/region labels use `Intl.DisplayNames`; regional numbers, dates and currency precision use `Intl`. The derived dataset and [Unicode license](../packages/domain/UNICODE-LICENSE.txt) are included. Registration, account settings, seller applications, requests and checkout accept international country codes and free-form Unicode cities rather than two predefined cities. Address entry accepts international address lines without requiring a particular state's format.

## Prices and financial history

Existing catalogue prices, budgets, fees, orders and journal entries use **NGN minor units**. Migration 009 adds country/currency metadata without changing amounts, paid-order status, reservations or ledger entries. New listings continue to use this accounting currency; a display preference does not change an agreement's billing currency.

Display conversions use the [Frankfurter v2 reference-rate API](https://frankfurter.dev/), queried by the server for the requested currency. No provider key is required. Quotes are validated, persisted and reused for six hours. Failed refreshes may use a clearly dated cached quote for up to seven days, with a 15-minute failure cooldown; older or unavailable quotes show original-currency prices. Concurrent identical requests share the fetch. Reference rates are estimates, and the UI labels converted prices with `≈`, a quote date and billing-currency notes. The hosted-payment button shows the original amount and currency.

Conversion and inverse conversion use decimal rational arithmetic and integer rounding. Currency precision comes from `Intl`: JPY has no fractional minor digits; KWD has three. Money inputs show local values but submit canonical integer amounts. Switching regions preserves the input's canonical amount, including amounts whose local display rounds to fewer digits. Price filters also operate on canonical amounts, so a currency switch does not silently reinterpret an existing budget.

Local deadlines preserve their UTC instant when time zones change. Local-to-UTC conversion rejects nonexistent or ambiguous clock-change times instead of silently shifting a deadline. Dates in order histories, requests, notifications and business operations use the selected time zone.

## Availability

Worldwide accounts and localized browsing do not imply worldwide provider coverage. The current OPay/Paystack, identity, payout and carrier integrations retain their existing supported-country/currency contracts. The server rejects unsupported provider actions before sending them. The demo supports domestic baskets in a seller's country; cross-border checkout requires a real route quote and currently fails with an explanation before reserving stock. No international carrier route, tax calculation, identity approval or native-currency settlement is fabricated.

Further work includes country-specific payment/verification/shipping adapters, native multi-currency settlement with reconciliation, taxes and reviewed cross-border carrier quotes. The account-free regional settings and display conversion work independently of those integrations.

## Verification

`tests/international.test.ts` covers country detection, decimal precision, inverse conversions, clock changes, rate caching/failure behavior, international registration and preservation of paid orders/journals during migration. `e2e/international.spec.ts` injects deterministic reference quotes to check US/UK/Japan pricing, persistence, input/UTC preservation, a Canadian seller and honest rate-outage fallback. Browser regression fixtures explicitly use `en-NG` and `Africa/Lagos` to preserve the original catalogue acceptance amounts. E2E servers never fetch external rates.

Sources: [Unicode CLDR supplemental data](https://github.com/unicode-org/cldr-json/tree/main/cldr-json/cldr-core/supplemental), [Frankfurter API](https://frankfurter.dev/).
